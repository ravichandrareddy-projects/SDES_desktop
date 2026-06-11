import fs from 'fs';
import path from 'path';

function walk(dir, callback) {
    fs.readdir(dir, function(err, list) {
        if (err) return callback(err);
        let pending = list.length;
        if (!pending) return callback(null);
        list.forEach(function(file) {
            file = path.resolve(dir, file);
            fs.stat(file, function(err, stat) {
                if (stat && stat.isDirectory()) {
                    walk(file, function(err, res) {
                        if (!--pending) callback(null);
                    });
                } else {
                    if (file.endsWith('.tsx') || file.endsWith('.ts')) {
                        let content = fs.readFileSync(file, 'utf8');
                        // Replace fontFamily inline styles
                        let newContent = content.replace(/fontFamily:\s*["'](?:'Rajdhani',\s*sans-serif|'Rajdhani')["']/g, 'fontFamily: "var(--app-font, \'Rajdhani\', sans-serif)"');
                        
                        // Also update GLASS_STYLE in SettingsView.tsx
                        if (file.endsWith('SettingsView.tsx')) {
                            newContent = newContent.replace(
                                /background:\s*"rgba\(11,16,30,0\.60\)",[\s\S]*?borderRadius:\s*16,/g,
                                'background: "rgba(11,16,30,var(--glass-alpha, 0.60))",\n  backdropFilter: "blur(30px) saturate(170%)",\n  WebkitBackdropFilter: "blur(30px) saturate(170%)",\n  borderRadius: "var(--card-radius, 16px)",'
                            );
                        }

                        // Also update Glass component in shared.tsx
                        if (file.endsWith('shared.tsx')) {
                            newContent = newContent.replace(
                                /className=\{`rounded-2xl border border-white\/10 \$\{className\}`\}[\s\S]*?background:\s*"rgba\(8,15,35,0\.55\)",[\s\S]*?boxShadow:\s*"0 4px 32px rgba\(0,0,0,0\.4\), inset 0 1px 0 rgba\(255,255,255,0\.07\)",[\s\S]*?\.\.\.style,[\s\S]*?\}\}/g,
                                'className={`sdes-glass ${className}`}\n      style={style}'
                            );
                        }

                        // App.tsx left toggle
                        if (file.endsWith('App.tsx')) {
                            newContent = newContent.replace(
                                /style=\{\{ background: "none", border: "none", cursor: "pointer", color: "#64748b", padding: 6, borderRadius: 6, marginRight: 8, display: "flex", alignItems: "center" \}\}/g,
                                'className="win-caption-button"\n              style={{ WebkitAppRegion: "no-drag", marginRight: 8, display: "flex" }}'
                            );
                        }

                        if (content !== newContent) {
                            fs.writeFileSync(file, newContent, 'utf8');
                            console.log('Updated', file);
                        }
                    }
                    if (!--pending) callback(null);
                }
            });
        });
    });
}

walk('c:/sdes/SDES_New_Build_with_WebWrappers/src', (err) => {
    if (err) console.error(err);
    else console.log('Done!');
});
