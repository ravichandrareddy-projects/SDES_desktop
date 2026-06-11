const fs = require('fs');
const path = require('path');

function replaceInDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      replaceInDir(fullPath);
    } else if (fullPath.endsWith('.tsx') || fullPath.endsWith('.ts')) {
      let content = fs.readFileSync(fullPath, 'utf-8');
      let original = content;
      content = content.replace(/'Orbitron',\s*monospace/g, "\"var(--app-font, 'Rajdhani', sans-serif)\"");
      content = content.replace(/"Orbitron",\s*monospace/g, "\"var(--app-font, 'Rajdhani', sans-serif)\"");
      content = content.replace(/'Share Tech Mono',\s*monospace/g, "\"var(--app-font, 'Rajdhani', sans-serif)\"");
      content = content.replace(/"Share Tech Mono",\s*monospace/g, "\"var(--app-font, 'Rajdhani', sans-serif)\"");
      
      // Also catch ones that might have extra quotes around them in styles
      // e.g., fontFamily: "'Orbitron', monospace" was matched above, but if it has outer quotes it'll end up with:
      // fontFamily: ""var(--app-font, 'Rajdhani', sans-serif)""
      // Let's just fix double quotes if they occur.
      content = content.replace(/""var\(--app-font, 'Rajdhani', sans-serif\)""/g, "\"var(--app-font, 'Rajdhani', sans-serif)\"");
      content = content.replace(/'"var\(--app-font, 'Rajdhani', sans-serif\)"'/g, "\"var(--app-font, 'Rajdhani', sans-serif)\"");
      
      if (content !== original) {
        fs.writeFileSync(fullPath, content);
        console.log('Updated: ' + fullPath);
      }
    }
  }
}

replaceInDir('src');
console.log('Done');
