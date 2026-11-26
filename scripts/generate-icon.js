const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 512,
    height: 512,
    show: false
  });

  const svgPath = path.resolve(__dirname, '../assets/icon.svg');
  const svgContent = fs.readFileSync(svgPath, 'utf-8');
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:transparent;">${svgContent}</body></html>`;

  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise((r) => setTimeout(r, 800));
  try {
    const image = await win.webContents.capturePage();
    const pngBuffer = image.toPNG();
    fs.writeFileSync(path.resolve(__dirname, '../assets/icon.png'), pngBuffer);
    fs.writeFileSync(path.resolve(__dirname, '../src/renderer/assets/icon.png'), pngBuffer);
    fs.writeFileSync(path.resolve(__dirname, '../assets/log.txt'), 'SUCCESS: ' + pngBuffer.length);
  } catch (err) {
    fs.writeFileSync(path.resolve(__dirname, '../assets/log.txt'), 'Capture error: ' + err.stack);
  }
  win.close();
  app.quit();
});
