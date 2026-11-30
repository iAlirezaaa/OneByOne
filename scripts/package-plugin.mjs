import {cp,mkdir,rm,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const raw=process.argv[2];if(!raw)throw Error('Usage: node scripts/package-plugin.mjs https://your-host/mcp');
const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/mcp'||url.search||url.hash)throw Error('Expected HTTPS MCP endpoint');
const root=resolve('dist-plugin/onebyone');await rm(root,{recursive:true,force:true});await mkdir(root,{recursive:true});await cp('plugin/onebyone',root,{recursive:true});
await writeFile(resolve(root,'mcp.json'),JSON.stringify({$schema:'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',mcpServers:{onebyone:{type:'streamable-http',url:url.href,extensions:{'com.openai':{auth:{type:'oauth'}}}}}},null,2)+'\n');console.log('Plugin package prepared. Configure OAuth and test before submission.');
