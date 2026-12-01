import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const [basicPath, demographicPath, outputPath] = process.argv.slice(2);
if (!outputPath) throw Error('Informe CSV básico, CSV demográfico e saída.');
const parse = bytes => new TextDecoder('windows-1252').decode(bytes).trim().split(/\r?\n/).map(line => line.split(';').map(field => field.replace(/^"|"$/g, '').replaceAll('""','"')));
const [basicBytes, demographicBytes] = await Promise.all([readFile(basicPath), readFile(demographicPath)]);
const records = bytes => { const [headers,...rows]=parse(bytes); return rows.map(row=>Object.fromEntries(headers.map((header,i)=>[header,row[i]]))); };
const basic=records(basicBytes).filter(row=>row.CD_MUN==='3306305');
const demographic=records(demographicBytes).filter(row=>row.CD_BAIRRO.startsWith('3306305'));
const keyed=new Map(demographic.map(row=>[row.CD_BAIRRO,row]));
if(basic.length!==new Set(basic.map(row=>row.CD_BAIRRO)).size||keyed.size!==demographic.length||basic.length!==demographic.length)throw Error('Códigos duplicados ou universo divergente');
const integer = value => { if(!/^\d+$/.test(value)) throw Error('Contagem ausente ou inválida'); return Number(value); };
const neighborhoods=basic.map(row=>{
 const d=keyed.get(row.CD_BAIRRO);
 if(!d||!/^3306305\d{3}$/.test(row.CD_BAIRRO))throw Error('Bairro sem correspondência');
 const population=integer(row.v0001);
 const demographicPopulation=integer(d.V01006);
 const age0to14=['V01031','V01032','V01033'].reduce((sum,key)=>sum+integer(d[key]),0);
 const age70plus=integer(d.V01041);
 if(age0to14+age70plus>demographicPopulation)throw Error('Faixas incompatíveis');
 return {code:row.CD_BAIRRO,name:row.NM_BAIRRO,population,demographicPopulation,age0to14,age70plus};
});
const sum=key=>neighborhoods.reduce((total,row)=>total+row[key],0);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
await writeFile(outputPath,JSON.stringify({
 source:'IBGE Censo 2022, agregados por bairro', municipality:'3306305',
 sources:[{file:'basico.zip',sha256:'c84bea0184477b8eb750948e50f87a7a57d2af4cfb71b1b061729e2f0a6b9a52'},{file:'demografia.zip',sha256:'b2b405df497ee73edff15db569dc077861e4a46e9cee1e49acb70e23d03d81e1'},{file:'dicionario.xlsx',sha256:'c2630e685e1156e4bd3a62c79c62b93a83d8a41bfa0da75f6e21b9404619c3f0'}],
 csvSha256:{basic:digest(basicBytes),demographic:digest(demographicBytes)},
 definitions:{population:'V0001 e V01006, total de pessoas',age0to14:'V01031 + V01032 + V01033',age70plus:'V01041, 70 anos ou mais',municipalReference:'261563 habitantes, população total municipal Censo 2022'},
 limits:'Há divergência de universo em seis bairros entre arquivos básico e demográfico. Não usar as proporções até esclarecer o dicionário e a edição. Bairros delimitados não necessariamente cobrem todo o município. A faixa 65+ não está disponível nesta agregação. Sem geometrias, renda ou saneamento.',
 totals:{neighborhoods:neighborhoods.length,population:sum('population'),age0to14:sum('age0to14'),age70plus:sum('age70plus'),demographicPopulation:sum('demographicPopulation'),mismatchedPopulation:neighborhoods.filter(row=>row.population!==row.demographicPopulation).length,municipalReference:261563,difference:261563-sum('population')},neighborhoods
},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({neighborhoods:neighborhoods.length,population:sum('population'),age0to14:sum('age0to14'),age70plus:sum('age70plus')}));
