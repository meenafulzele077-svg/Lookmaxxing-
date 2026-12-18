const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.ico':'image/x-icon'};
http.createServer(async(req,res)=>{
 try{
  let urlPath=decodeURIComponent((req.url||'/').split('?')[0]);
  if(urlPath==='/'||urlPath==='')urlPath='/index.html';
  const file=path.resolve(root,'.'+urlPath);
  if(file!==root&&!file.startsWith(root+path.sep))throw new Error('bad path');
  const data=await fs.promises.readFile(file);
  res.writeHead(200,{
   'Content-Type':mime[path.extname(file).toLowerCase()]||'application/octet-stream',
   'Cache-Control':'no-store',
   'X-Content-Type-Options':'nosniff',
   'Referrer-Policy':'strict-origin-when-cross-origin'
  });
  res.end(data);
 }catch(e){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff'});res.end('Not found');}
}).listen(8080,'127.0.0.1',()=>console.log('LookMaxing running at http://127.0.0.1:8080'));
