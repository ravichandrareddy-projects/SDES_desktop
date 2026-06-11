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
                        
                        // Replace hardcoded rgba(11,16,30,0.6) with CSS variable
                        let newContent = content.replace(/rgba\(11,16,30,0\.6\)/g, 'rgba(11,16,30,var(--glass-alpha, 0.60))');

                        // Just in case there are 0.60
                        newContent = newContent.replace(/rgba\(11,16,30,0\.60\)/g, 'rgba(11,16,30,var(--glass-alpha, 0.60))');

                        if (content !== newContent) {
                            fs.writeFileSync(file, newContent, 'utf8');
                            console.log('Updated glass in', file);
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
    else console.log('Glass fix done!');
});
