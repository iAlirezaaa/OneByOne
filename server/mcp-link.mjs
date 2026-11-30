import {openStore,keyFrom} from './db.mjs';
const [action,email,subject,mode]=process.argv.slice(2);
if(!['link','revoke'].includes(action)||!email||action==='link'&&(!subject||subject.length>512||!['read','write'].includes(mode)))throw Error('Usage: node server/mcp-link.mjs link ACCOUNT_EMAIL VERIFIED_SUBJECT read|write; or revoke ACCOUNT_EMAIL');
const store=openStore(process.env.DB_PATH||'data/onebyone.sqlite',keyFrom(process.env.ONEBYONE_DATA_KEY));
try{
 const user=store.findUser(email.trim().toLowerCase());if(!user)throw Error('Unknown OneByOne account');
 if(action==='revoke'){store.run('DELETE FROM mcp_identities WHERE user_id=?',user.id);console.log('Connection revoked.');}
 else{
  const issuer=new URL(process.env.MCP_ISSUER);if(issuer.protocol!=='https:'||issuer.username||issuer.password||issuer.hash||issuer.search)throw Error('Invalid issuer');
  store.run('INSERT INTO mcp_identities(issuer,subject,user_id,allow_write,created_at) VALUES(?,?,?,?,?)',issuer.href,subject,user.id,mode==='write'?1:0,Date.now());
  console.log('Verified subject linked. OAuth scope is still required.');
 }
}finally{store.close();}
