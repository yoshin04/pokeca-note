import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import console from 'node:console';
import ts from 'typescript';
const root=process.cwd(),source=path.join(root,'src');
const config=ts.readConfigFile(path.join(root,'tsconfig.json'),ts.sys.readFile);
const options=ts.parseJsonConfigFileContent(config.config,ts.sys,root).options;
const files=ts.sys.readDirectory(source,['.ts','.tsx']).filter(f=>!f.endsWith('.test.ts'));
const graph=new Map();
for(const file of files){
 const relative=path.relative(source,file).replaceAll('\\','/');
 if(relative.startsWith('domain/')&&/^(domain|types|models|index)\.tsx?$/.test(path.basename(file)))throw Error(`Ambiguous domain module: ${relative}`);
 const ast=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
 const edges=new Set();
 const add=specifier=>{if(typeof specifier!=='string'||!specifier.startsWith('.'))return;const resolved=ts.resolveModuleName(specifier,file,options,ts.sys).resolvedModule?.resolvedFileName;if(resolved?.startsWith(source+path.sep)&&!resolved.endsWith('.test.ts'))edges.add(resolved);};
 function visit(n){if((ts.isImportDeclaration(n)||ts.isExportDeclaration(n))&&n.moduleSpecifier)add(n.moduleSpecifier.text);if(ts.isImportTypeNode(n)&&ts.isLiteralTypeNode(n.argument))add(n.argument.literal.text);if(ts.isCallExpression(n)&&n.expression.kind===ts.SyntaxKind.ImportKeyword&&n.arguments[0]&&ts.isStringLiteral(n.arguments[0]))add(n.arguments[0].text);ts.forEachChild(n,visit);}
 visit(ast);graph.set(file,edges);
}
const done=new Set(),active=[];
function walk(file){const index=active.indexOf(file);if(index>=0)throw Error('Module cycle: '+[...active.slice(index),file].map(p=>path.relative(root,p)).join(' -> '));if(done.has(file))return;active.push(file);for(const edge of graph.get(file)??[])walk(edge);active.pop();done.add(file);}
for(const file of files)walk(file);
console.log(`Module graph PASS: ${files.length} production modules; no cycles or layer-name domain aggregates`);
