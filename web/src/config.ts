// Network settings. The app runs on Onyx testnet or Gno.land mainnet.
// Pick with ?net=mainnet or ?net=testnet, or from Settings. The choice is remembered.
const COMMON = {
  TG_BOT: 'hearthalerts_bot',
  VIDEO_ID: '', // YouTube video id for the demo, e.g. 'dQw4w9WgXcQ'
  LIVE: true,
  GITHUB: 'https://github.com/devshaydez/hearth',
};
// The vault address depends only on its package path, so it is the same on both networks.
const PATHS = {
  VAULT_PATH: 'gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2',
  VAULT_ADDR: 'g13p5u78lrgu09m9g5p66rhv0r3y2skar63nhpc9',
  PAYEES_PATH: 'gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_payees2',
  NAMES_PATH: 'gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_names',
};
const NETS: any = {
  testnet: {
    NET: 'testnet', LABEL: 'Onyx · onyx-1', BANNER: 'Testnet', CHAIN_NAME: 'Gno.land Onyx',
    CHAIN: 'onyx-1', RPC: 'https://rpc.onyx.testnets.gno.land:443',
    EXPLORER: 'https://onyx.testnets.gno.land', FAUCET: 'https://faucet.gno.land',
    INDEXER: 'https://indexer.onyx.testnets.gno.land',
    KEEPER_URL: 'https://hearth-keeper-one.vercel.app', KEEPER_NET: '',
  },
  mainnet: {
    NET: 'mainnet', LABEL: 'Gno.land · gnoland-1', BANNER: 'Mainnet', CHAIN_NAME: 'Gno.land',
    CHAIN: 'gnoland-1', RPC: 'https://rpc.gno.land:443',
    EXPLORER: 'https://gno.land', FAUCET: '',
    INDEXER: '',
    KEEPER_URL: 'https://hearth-keeper-one.vercel.app', KEEPER_NET: 'main',
  },
};
(function () {
  let net = 'testnet';
  try {
    const q = /[?&]net=(mainnet|testnet)\b/.exec(location.search);
    if (q) { net = q[1]; localStorage.setItem('hearth.net', net); }
    else { const s = localStorage.getItem('hearth.net'); if (s === 'mainnet' || s === 'testnet') net = s; }
  } catch (e) { /* storage can be unavailable */ }
  window.HEARTH_CONFIG = Object.assign({}, COMMON, PATHS, NETS[net]);
})();
