'use strict';
const {existsSync}=require('node:fs'),path=require('node:path');
const windows=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean);
const browser=process.env.ATLAS_BROWSER||[
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
 '/Applications/Chromium.app/Contents/MacOS/Chromium',
 '/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser',
 ...windows.map(base=>path.join(base,'Google','Chrome','Application','chrome.exe'))
].find(existsSync);
if(!browser||!existsSync(browser))throw Error('Задайте ATLAS_BROWSER с полным путём к Chrome или Chromium.');
module.exports=browser;
