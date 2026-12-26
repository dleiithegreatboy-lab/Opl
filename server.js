// OPULENCE V6.9 secure quote proxy — Node.js 20+
const http = require('node:http');
const { URL } = require('node:url');
const API_KEY = process.env.ZERO_EX_API_KEY;
const PORT = Number(process.env.PORT || 3000);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'https://dleiithegreatboy-lab.github.io';
const CHAINS = {
 polygon: {
  id: 137,
  name: 'Polygon',
  gasToken: 'POL',
  usdc: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
  weth: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619'
},
 base:{id:8453,name:'Base',gasToken:'ETH',usdc:'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',weth:'0x4200000000000000000000000000000000000006'},
 arbitrum:{id:42161,name:'Arbitrum',gasToken:'ETH',usdc:'0xaf88d065e77c8cc2239327c5edb3a432268e5831',weth:'0x82af49447d8a07e3bd95bd0d56f35241523fbab1'},
 optimism:{id:10,name:'Optimism',gasToken:'ETH',usdc:'0x0b2c639c533813f4aa9d7837caf62653d097ff85',weth:'0x4200000000000000000000000000000000000006'}
};
const hits=new Map();
function send(res,status,obj,origin){res.writeHead(status,{'content-type':'application/json; charset=utf-8','access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type','vary':'Origin','cache-control':'no-store'});res.end(JSON.stringify(obj));}
function parseUnits(value,decimals){const s=String(value);if(!/^\d+(\.\d+)?$/.test(s))throw new Error('Importe inválido');const [a,b='']=s.split('.');if(b.length>decimals)throw new Error('Demasiados decimales');return BigInt(a)*10n**BigInt(decimals)+BigInt((b+'0'.repeat(decimals)).slice(0,decimals)||'0');}
function formatUnits(value,decimals){const n=BigInt(value);const base=10n**BigInt(decimals);const whole=n/base;const frac=(n%base).toString().padStart(decimals,'0').replace(/0+$/,'');return frac?`${whole}.${frac}`:String(whole);}
async function getPrice(chain,sellToken,buyToken,sellAmount){
 const params=new URLSearchParams({chainId:String(chain.id),sellToken,buyToken,sellAmount:String(sellAmount)});
 const r=await fetch('https://api.0x.org/swap/allowance-holder/price?'+params,{headers:{'0x-api-key':API_KEY,'0x-version':'v2','accept':'application/json'},signal:AbortSignal.timeout(15000)});
 const body=await r.json().catch(()=>({}));
if (!r.ok) {
  console.error("ERROR 0X:", r.status, JSON.stringify(body));
  throw new Error(JSON.stringify(body));
} if(!body.buyAmount)throw new Error('0x no devolvió buyAmount');
 return body;
}
async function handle(req,res){
 const origin=req.headers.origin||'';
 if(origin && origin!==ALLOWED_ORIGIN && origin!=='http://localhost:3000' && origin!=='http://127.0.0.1:3000'){send(res,403,{error:'Origen no autorizado'},ALLOWED_ORIGIN);return;}
 if(req.method==='OPTIONS'){res.writeHead(204,{'access-control-allow-origin':origin||ALLOWED_ORIGIN,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type','vary':'Origin'});res.end();return;}
 const url=new URL(req.url,`http://${req.headers.host}`);
 if(req.method==='GET'&&url.pathname==='/health'){send(res,200,{ok:true,service:'OPULENCE Quote Proxy',mode:'READ_ONLY',apiKeyConfigured:Boolean(API_KEY)},origin||ALLOWED_ORIGIN);return;}
 if(req.method!=='POST'||url.pathname!=='/api/cycle-quote'){send(res,404,{error:'Ruta no encontrada'},origin||ALLOWED_ORIGIN);return;}
 if(!API_KEY){send(res,503,{error:'ZERO_EX_API_KEY no está configurada en el servidor'},origin||ALLOWED_ORIGIN);return;}
 const ip=req.socket.remoteAddress||'unknown',now=Date.now(),recent=(hits.get(ip)||[]).filter(t=>now-t<60000);if(recent.length>=12){send(res,429,{error:'Límite de 12 cotizaciones por minuto alcanzado'},origin||ALLOWED_ORIGIN);return;}recent.push(now);hits.set(ip,recent);
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>10000){send(res,413,{error:'Solicitud demasiado grande'},origin||ALLOWED_ORIGIN);return;}}
 try{
  const entrada = JSON.parse(raw || '{}');

const nombreCadena = entrada.cadena ?? entrada.chain;
const chain = CHAINS[nombreCadena];

if (!chain) {
  throw new Error(
    'Red no soportada. Elegí Polygon, Base, Arbitrum u Optimism.'
  );
}
const amount = Number(
  entrada.cantidadUsdc ?? entrada.amountUsdc
);

if (
  !Number.isFinite(amount) ||
  amount < 10 ||
  amount > 100000
) {
  throw new Error(
    'El capital de prueba debe estar entre 10 y 100000 USDC.'
  );
}
  const sellUsdc=parseUnits(amount.toFixed(6),6);
  const first=await getPrice(chain,chain.usdc,chain.weth,sellUsdc);
  const second=await getPrice(chain,chain.weth,chain.usdc,BigInt(first.buyAmount));
  const gas1=BigInt(first.gas||first.estimatedGas||0),gas2=BigInt(second.gas||second.estimatedGas||0);
  const gp1=BigInt(first.gasPrice||0),gp2=BigInt(second.gasPrice||0);
  const gasWei=gas1*gp1+gas2*gp2;
  const output=BigInt(second.buyAmount);
  const result={ok:true,mode:'READ_ONLY_INDICATIVE',provider:'0x Swap API v2',network:chain.name,chainId:chain.id,gasToken:chain.gasToken,amountUsdc:amount,
   first:{buyAmountRaw:String(first.buyAmount),buyAmountFormatted:formatUnits(first.buyAmount,18),estimatedGas:String(gas1),gasPriceWei:String(gp1),blockNumber:first.blockNumber||null,liquidityAvailable:first.liquidityAvailable??null,estimatedPriceImpact:first.estimatedPriceImpact??null},
   second:{buyAmountRaw:String(second.buyAmount),buyAmountFormatted:formatUnits(second.buyAmount,6),estimatedGas:String(gas2),gasPriceWei:String(gp2),blockNumber:second.blockNumber||null,liquidityAvailable:second.liquidityAvailable??null,estimatedPriceImpact:second.estimatedPriceImpact??null},
   gasCostNative:formatUnits(gasWei,18),gasUnits:String(gas1+gas2),liquidityAvailable:first.liquidityAvailable!==false&&second.liquidityAvailable!==false,
   grossPnlUsdc:formatUnits(output-sellUsdc,6),disclaimer:'Indicative quotes only. Not a firm quote, not an execution simulation, and not a guarantee of profit.'};
  send(res,200,result,origin||ALLOWED_ORIGIN);
 }catch(e){send(res,400,{error:e.message||'Error procesando cotización'},origin||ALLOWED_ORIGIN);}
}
http.createServer((req,res)=>handle(req,res).catch(()=>send(res,500,{error:'Error interno del quote proxy'},req.headers.origin||ALLOWED_ORIGIN))).listen(PORT,'0.0.0.0',()=>console.log(`OPULENCE quote proxy listening on ${PORT}`));
