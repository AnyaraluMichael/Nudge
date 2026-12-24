const {app,BrowserWindow}=require('electron'),fs=require('fs');app.disableHardwareAcceleration();
app.whenReady().then(async()=>{const h=fs.readFileSync('app/index.html','utf8');let s=h.match(/<svg id="bell"[\s\S]*?<\/svg>/)[0];
s=s.replace(/<g class="eyes shut">[\s\S]*?<\/g><g class="eyes glad">[\s\S]*?<\/g>/,'').replace(/<ellipse class="mouth oh"[^>]*>/,'').replace('viewBox="0 0 64 64"','viewBox="0 0 64 64" width="256" height="256"');
const st='<style>*{margin:0}body{background:transparent;overflow:hidden}.skin{fill:#ffc145}#clap circle{fill:#9f782b}ellipse{fill:#2b1a00}.smile{fill:none;stroke:#2b1a00;stroke-width:2.8;stroke-linecap:round}svg{display:block}</style>';
const w=new BrowserWindow({show:false,width:256,height:256,useContentSize:true,frame:false,transparent:true,webPreferences:{offscreen:true}});
await w.loadURL('data:text/html,'+encodeURIComponent(st+s));await new Promise(r=>setTimeout(r,800));
const i=(await w.webContents.capturePage()).resize({width:256,height:256});fs.writeFileSync('build/icon.png',i.toPNG());fs.writeFileSync('app/tray.png',i.resize({width:32,height:32,quality:'best'}).toPNG());app.exit()})
