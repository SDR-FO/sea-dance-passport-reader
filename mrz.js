(function(root){
const keys=['surname','given','number','nationality','birth','sex','expiry','issuer'];
function check(s){return [...s].reduce((a,c,i)=>a+Math.max(0,'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(c))*[7,3,1][i%3],0)%10}
function num(s){return s.replace(/O/g,'0').replace(/[IL]/g,'1').replace(/Z/g,'2').replace(/S/g,'5').replace(/B/g,'8')}
function date(s){if(!/^\d{6}$/.test(s))return '';let m=+s.slice(2,4),d=+s.slice(4);return m>=1&&m<=12&&d>=1&&d<=31?s.slice(4)+'/'+s.slice(2,4)+'/'+s.slice(0,2):''}
function country(s){return /^D[<C]{0,2}$/.test(s)?'DEU':s;}
function parse(text){
let source=text.toUpperCase().split(/\r?\n/).map(s=>s.replace(/[«‹〈]/g,'<'));
let rows=source.map(s=>({original:s,compact:s.replace(/[^A-Z0-9<]/g,'')})).filter(r=>r.compact.length>=30);
let lines=rows.map(r=>r.compact);
let a=lines.find(s=>/^P[A-Z<][A-Z<]{3}/.test(s)),b=a&&lines[lines.indexOf(a)+1];if(!a||!b)return null;
let original=a+'\n'+b, warnings=[];
// TD3 name area: surname << given names < additional names << trailing padding.
// Never globally replace C; genuine letters must survive. Names have no checksum.
let n=a.slice(5), fixed=n, changed=false;
// OCR whitespace is only evidence, never a dictionary-based guess.
let nameSource=rows[lines.indexOf(a)].original.trim();
let compactCount=0, spaced='';
for(let i=0;i<nameSource.length;i++){
 let ch=nameSource[i];
 if(/[A-Z0-9<]/.test(ch)){compactCount++;if(compactCount>5)spaced+=ch;}
 else if(/\s/.test(ch)&&compactCount>5){let before=nameSource.slice(0,i).trimEnd().slice(-1),after=nameSource.slice(i).trimStart()[0]||'';if(/[A-Z]/.test(before)&&/[A-Z]/.test(after)&&!spaced.endsWith('<'))spaced+='<';}
}
if(spaced!==n&&spaced.length<=39&&fixed.includes('<<')){fixed=spaced;warnings.push('OCR spaces interpreted as name separators; verify names.');}

// Strong trailing OCR filler pattern: three or more C/filler characters, with
// at least two C characters. A single terminal C (MARC) is never stripped.
// Preserve a genuine C immediately before a clearly printed filler run.
// Treat a sustained trailing filler-like run as padding, including mixed C/<.
// Preserve a single terminal C before genuine fillers (MARC, ERIC).
fixed=fixed.replace(/[C<]{3,}$/, tail=>{
  const count=(tail.match(/C/g)||[]).length;
  if(count<2)return tail;
  // A single leading C followed by a printed filler belongs to the name;
  // later C characters in the padding are likely OCR errors.
  if(/^C</.test(tail))return 'C'+tail.slice(1).replace(/C/g,'<');
  // An all-C run is ambiguous: correct only three or more consecutive Cs.
  if(/^C+$/.test(tail)&&tail.length<3)return tail;
  return tail.replace(/C/g,'<');
});
// Repair only an embedded C between actual fillers; avoid consuming a C
// immediately before or after a separator (e.g. MARC or CECILIA).
// No internal C replacement: a standalone C can be a genuine name initial.
let sep=fixed.indexOf('<<');
// If a clear surname separator is missing, do not invent one.
let surname='',given='';
const clean=s=>s.replace(/<+/g,' ').trim();
if(sep<0){surname=clean(fixed.replace(/<+$/,''));warnings.push('Name separator uncertain; edit MRZ manually.');}
else{
 surname=clean(fixed.slice(0,sep));
 let rest=fixed.slice(sep+2), end=rest.indexOf('<<');
 // Four consecutive C characters are a strong padding signal even with OCR noise after them.
 let suspect=rest.search(/C{4,}/);if(suspect>=0&&(end<0||suspect<end)){end=suspect;warnings.push('Likely C filler run ignored. Verify the name ending.');}
 // Once the given-name field ends, ignore everything in the padding area.
 if(end>=0){if(/[A-Z0-9]/.test(rest.slice(end)))warnings.push('Text after name filler ignored. Verify names.');rest=rest.slice(0,end);}
 given=clean(rest);
}
changed=fixed!==n;
if(changed)warnings.push('Likely C-to-filler corrections in name line. Verify names.');
if(given&&!given.includes(' '))warnings.push('Verify given-name spacing against the printed passport; missing separators cannot be recovered with certainty.');
if(a.length===44&&/[A-Z]$/.test(fixed))warnings.push('Name may be truncated in MRZ; compare printed name.');
let fields={surname,given,issuer:country(a.slice(2,5))};
let ok=false,checks=[];
if(b.length===44){let birth=num(b.slice(13,19)),exp=num(b.slice(21,27)),p=b.slice(0,9);checks=[check(p)===+num(b[9]),check(birth)===+num(b[19]),check(exp)===+num(b[27])];Object.assign(fields,{number:clean(p),nationality:country(b.slice(10,13)),birth:date(birth),sex:b[20],expiry:date(exp)});let optional=b.slice(28,42),opt=b[42];checks.push((/^<+$/.test(optional)&&['<','0'].includes(opt))||check(optional)===+opt,check(b.slice(0,10)+b.slice(13,20)+b.slice(21,43))===+b[43]);ok=a.length===44&&checks.every(Boolean)&&!!fields.birth&&!!fields.expiry&&/^[MF<X]$/.test(fields.sex)&&fixed.includes('<<')}
return {fields,ok,checks,raw:original,corrected:a.slice(0,5)+fixed+'\n'+b,warnings,score:Object.values(fields).filter(Boolean).length+checks.filter(Boolean).length*3+(ok?30:0)}
}root.MRZ={parse,check,keys,country};if(typeof module!=='undefined')module.exports=root.MRZ})(typeof window!=='undefined'?window:globalThis);
