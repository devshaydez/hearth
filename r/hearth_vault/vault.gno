// Package hearth_vault is the Hearth vault realm. Depositors stake GNS through
// GnoSwap's governance staker; the earnings (protocol fees) are tracked in a
// separate ledger and pay standing orders. The deposit is never used to pay an
// order unless that order explicitly allows a capped amount of capital.
package hearth_vault

import (
	"strconv"
	"time"

	"chain"

	"gno.land/p/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearthacct"
	"gno.land/r/gnoland/wugnot"
	"gno.land/r/gnoswap/gns"
	"gno.land/r/gnoswap/gov/staker"
)

const (
	GNS    = "gno.land/r/gnoswap/gns.GNS"
	WUGNOT = "gno.land/r/gnoland/wugnot.wugnot"

	// GnoSwap governance staker (proxy realm) address; GNS allowances go here.
	StakerAddr address = "g1em9s40nfrwd2aqn9ypjv7d9x9z9c8uk5uxrza9"

	MaxOrders   = 10
	MinTickSecs = 30

	KindFixed   = 0
	KindPercent = 1

	StateActive    = 0
	StatePaused    = 1
	StateCancelled = 2
)

// Order is one standing order.
type Order struct {
	ID           int
	Payee        address
	Token        string
	Kind         int   // KindFixed or KindPercent
	Amount       int64 // fixed amount, or basis points for percent orders
	PeriodSecs   int64
	NextDue      int64
	Funding      int // hearthacct.YieldOnly or hearthacct.YieldThenCapital
	CapCap       int64
	ReserveFloor int64
	State        int
	Arrears      int64
	SeenEarned   int64 // owner's earned yield in Token when this order last ran
	Paid         int64
}

// Account is one depositor.
type Account struct {
	Acc         *hearthacct.Owner
	Orders      []*Order
	NextID      int
	Earned      map[string]int64 // yield ever credited, per token
	CapitalUsed int64
	Exiting     int64
	ExitReadyAt int64
	LastTick    int64
}

var (
	pool    = hearthacct.NewPool()
	accts   = map[address]*Account{}
	owners  []address
	tokens  = []string{GNS, WUGNOT}
	harvest int64 // times Harvest ran
)

func supported(tok string) bool { return tok == GNS || tok == WUGNOT }

func balanceOf(tok string, who address) int64 {
	if tok == GNS {
		return gns.BalanceOf(who)
	}
	return wugnot.BalanceOf(who)
}

func send(cur realm, tok string, to address, amt int64) {
	if tok == GNS {
		gns.Transfer(cross(cur), to, amt)
		return
	}
	wugnot.Transfer(cross(cur), to, amt)
}

func account(who address) *Account {
	a, ok := accts[who]
	if !ok {
		a = &Account{Acc: hearthacct.NewOwner(), Earned: map[string]int64{}, NextID: 1}
		accts[who] = a
		owners = append(owners, who)
	}
	return a
}

func i64(v int64) string { return strconv.FormatInt(v, 10) }

// settle credits an account with yield earned since its last checkpoint and
// records how much was newly earned per token.
func settle(a *Account) {
	for _, tok := range tokens {
		before := a.Acc.Credited[tok]
		if err := pool.Settle(a.Acc, tok); err != nil {
			panic(err.Error())
		}
		a.Earned[tok] += a.Acc.Credited[tok] - before
	}
}

// Deposit pulls amount GNS from the caller (who must have approved this realm
// first), keeps `reserve` of it liquid and stakes the rest in GnoSwap.
func Deposit(cur realm, amount, reserve int64) {
	caller := cur.Previous().Address()
	if amount <= 0 || reserve < 0 || reserve > amount {
		panic("bad amounts")
	}
	self := cur.Address()
	gns.TransferFrom(cross(cur), caller, self, amount)

	a := account(caller)
	a.Acc.Reserve += amount
	toStake := amount - reserve
	if toStake > 0 {
		if err := pool.Stake(a.Acc, toStake); err != nil {
			panic(err.Error())
		}
		gns.Approve(cross(cur), StakerAddr, toStake)
		staker.Delegate(cross(cur), self, toStake, "")
	}
	chain.Emit("Deposited", "owner", caller.String(), "amount", i64(amount), "reserve", i64(reserve))
}

// Harvest collects new protocol-fee rewards from GnoSwap and shares them
// among stakers. Permissionless.
func Harvest(cur realm) {
	self := cur.Address()
	_, claimable, err := staker.GetClaimableRewardByAddress(self)
	if err != nil {
		panic(err.Error())
	}
	for _, tok := range tokens {
		if claimable[tok] <= 0 {
			continue
		}
		before := balanceOf(tok, self)
		staker.CollectProtocolFeeReward(cross(cur), tok)
		got := balanceOf(tok, self) - before
		if got > 0 {
			if err := pool.AddYield(tok, got); err != nil {
				panic(err.Error())
			}
			chain.Emit("Harvested", "token", tok, "amount", i64(got))
		}
	}
	harvest++
}

// AddOrder creates a standing order for the caller. Percent orders take a
// share (in basis points) of newly earned yield in `token`.
func AddOrder(cur realm, payee address, token string, kind int, amount, periodSecs int64, funding int, capCap, reserveFloor int64) int {
	caller := cur.Previous().Address()
	a := account(caller)
	if len(a.Orders) >= MaxOrders {
		panic("too many orders")
	}
	if !supported(token) || amount <= 0 || periodSecs <= 0 {
		panic("bad order")
	}
	if kind == KindPercent && amount > 10000 {
		panic("percent above 100%")
	}
	if hearthacct.Funding(funding) == hearthacct.YieldThenCapital {
		if token != GNS || capCap <= 0 {
			panic("capital funding needs GNS and a cap")
		}
	}
	id := a.NextID
	a.NextID++
	a.Orders = append(a.Orders, &Order{
		ID: id, Payee: payee, Token: token, Kind: kind, Amount: amount,
		PeriodSecs: periodSecs, NextDue: time.Now().Unix() + periodSecs,
		Funding: funding, CapCap: capCap, ReserveFloor: reserveFloor,
		SeenEarned: a.Earned[token],
	})
	chain.Emit("OrderAdded", "owner", caller.String(), "id", strconv.Itoa(id), "payee", payee.String())
	return id
}

// CancelOrder ends one of the caller's orders.
func CancelOrder(cur realm, id int) {
	caller := cur.Previous().Address()
	a := account(caller)
	for _, o := range a.Orders {
		if o.ID == id {
			o.State = StateCancelled
			chain.Emit("OrderCancelled", "owner", caller.String(), "id", strconv.Itoa(id))
			return
		}
	}
	panic("no such order")
}

// Tick settles an owner's yield and pays every order that is due. It is
// permissionless; a keeper normally calls it. It never pays from anything but
// yield unless the order explicitly allows capped capital.
func Tick(cur realm, owner address) {
	a, ok := accts[owner]
	if !ok {
		panic("unknown owner")
	}
	now := time.Now().Unix()
	if a.LastTick != 0 && now-a.LastTick < MinTickSecs {
		panic("ticked too recently")
	}
	a.LastTick = now
	settle(a)

	for _, o := range a.Orders {
		if o.State != StateActive || !hearthacct.DueAt(o.NextDue, now) {
			continue
		}
		var base int64
		if o.Kind == KindFixed {
			base = o.Amount
		} else {
			fresh := a.Earned[o.Token] - o.SeenEarned
			p, err := hearthacct.PercentOfYield(fresh, o.Amount)
			if err != nil {
				panic(err.Error())
			}
			base = p
		}
		owed := base + o.Arrears
		funding := hearthacct.Funding(o.Funding)
		if o.Token != GNS {
			funding = hearthacct.YieldOnly
		}
		plan := hearthacct.PlanPayout(owed, a.Acc.Credited[o.Token], funding, o.CapCap, a.Acc.Reserve, o.ReserveFloor)

		if plan.FromYield > 0 {
			if err := a.Acc.Spend(o.Token, plan.FromYield); err != nil {
				panic(err.Error())
			}
		}
		if plan.FromCapital > 0 {
			a.Acc.Reserve -= plan.FromCapital
			a.CapitalUsed += plan.FromCapital
		}
		pay := plan.FromYield + plan.FromCapital
		if pay > 0 {
			send(cur, o.Token, o.Payee, pay)
		}
		o.Arrears = plan.Arrears
		o.Paid += pay
		o.SeenEarned = a.Earned[o.Token]
		o.NextDue = hearthacct.NextDue(o.NextDue, o.PeriodSecs, now)

		switch {
		case pay > 0 && plan.Arrears == 0:
			chain.Emit("OrderPaid", "owner", owner.String(), "id", strconv.Itoa(o.ID), "amount", i64(pay), "fromCapital", i64(plan.FromCapital))
		case pay > 0:
			chain.Emit("OrderPartial", "owner", owner.String(), "id", strconv.Itoa(o.ID), "paid", i64(pay), "owed", i64(plan.Arrears))
		default:
			chain.Emit("OrderFailed", "owner", owner.String(), "id", strconv.Itoa(o.ID), "reason", plan.Reason)
		}
	}
}

// RequestWithdraw starts unstaking `amount` GNS. It stops earning at once and
// becomes claimable after GnoSwap's lockup. (Claiming is added next.)
func RequestWithdraw(cur realm, amount int64) {
	caller := cur.Previous().Address()
	a := account(caller)
	if err := pool.Unstake(a.Acc, amount); err != nil {
		panic(err.Error())
	}
	staker.Undelegate(cross(cur), cur.Address(), amount)
	a.Exiting += amount
	a.ExitReadyAt = time.Now().Unix() + staker.GetUnDelegationLockupPeriod()
	chain.Emit("WithdrawRequested", "owner", caller.String(), "amount", i64(amount))
}

// Render is the public dashboard.
func Render(path string) string {
	out := "# Hearth vault\n\n"
	out += "Testnet only. Total staked: " + i64(pool.TotalStaked) + " (6 decimals). Harvests run: " + strconv.Itoa(int(harvest)) + ".\n\n"
	for _, tok := range tokens {
		out += "- Yield received in " + tok + ": " + i64(pool.TotalYield[tok]) + "\n"
	}
	out += "\n## Accounts\n\n"
	if len(owners) == 0 {
		out += "No deposits yet.\n"
	}
	for _, w := range owners {
		a := accts[w]
		out += "### " + w.String() + "\n\n"
		out += "Staked " + i64(a.Acc.Staked) + ", reserve " + i64(a.Acc.Reserve) + ", capital used " + i64(a.CapitalUsed) + ", exiting " + i64(a.Exiting) + "\n\n"
		for _, o := range a.Orders {
			out += "- order " + strconv.Itoa(o.ID) + " to " + o.Payee.String() + " in " + o.Token + ", paid " + i64(o.Paid) + ", owed " + i64(o.Arrears) + ", state " + strconv.Itoa(o.State) + "\n"
		}
		out += "\n"
	}
	return out
}
