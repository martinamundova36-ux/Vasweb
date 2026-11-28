// Only descriptive values are translated. Identity numbers and proper names stay intact.
const normalize=value=>String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[.]/g,'').trim().replace(/\s+/g,' ');
const nationalities=[
 ['Ukrainian','ukrajinka|ukrajinec|ukrajinska|ukrajinsky|ukrajina|uk|ua|українська|украинская|українець|українка'],
 ['Slovak','slovenka|slovak|slovenska|slovensky|slovensko|sk'],
 ['Czech','ceska|cech|cesky|cesko|cz'],['Polish','polka|poliak|polska|polsky|polsko|pl'],
 ['Hungarian','madarka|madar|madarska|madarsky|madarsko|hu'],['Russian','ruska|rus|rusky|rusko|ru|русская|русский'],
 ['Belarusian','bieloruska|bielorus|bielorusky|bielorusko|by|белорусская'],
 ['German','nemka|nemec|nemecka|nemecky|nemecko|de'],['Austrian','rakusanka|rakusan|rakuska|rakusky|rakusko|at'],
 ['Italian','talianka|talian|talianska|taliansky|taliansko|it'],['Spanish','spanielka|spaniel|spanielska|spanielsky|spanielsko|es'],
 ['French','francuzka|francuz|francuzska|francuzsky|francuzsko|fr'],['British','britka|brit|britska|britsky|gb'],
 ['Irish','irka|ir|irska|irsky|irsko|ie'],['American','americanka|american|americka|americky|us|usa'],
 ['Romanian','rumunka|rumun|rumunska|rumunsky|rumunsko|ro'],['Bulgarian','bulharka|bulhar|bulharska|bulharsky|bulharsko|bg'],
 ['Serbian','srbka|srb|srbska|srbsky|srbsko|rs'],['Croatian','chorvatka|chorvat|chorvatska|chorvatsky|chorvatsko|hr'],
 ['Slovenian','slovinka|slovinec|slovinska|slovinsky|slovinsko|si'],['Moldovan','moldavka|moldavec|moldavska|moldavsky|moldavsko|md'],
 ['Georgian','gruzinka|gruzinec|gruzinska|gruzinsky|gruzinsko|ge'],['Armenian','armenka|armen|armenska|armensky|armensko|am'],
 ['Azerbaijani','azerbajdzanka|azerbajdzanec|azerbajdzanska|azerbajdzansky|azerbajdzan|az'],
 ['Kazakh','kazaska|kazach|kazasska|kazassky|kazachstan|kz'],['Uzbek','uzbecka|uzbek|uzbecky|uzbekistan|uz'],
 ['Turkish','turkyna|turek|turecka|turecky|turecko|tr'],['Chinese','cinanka|cinan|cinska|cinsky|cina|cn'],
 ['Vietnamese','vietnamka|vietnamec|vietnamska|vietnamsky|vietnam|vn'],['Indian','indka|ind|indicka|indicky|india|in'],
 ['Greek','grekyna|grek|grecka|grecky|grecko|gr'],['Portuguese','portugalka|portugalec|portugalska|portugalsky|portugalsko|pt'],
 ['Dutch','holandanka|holandan|holandska|holandsky|holandsko|nl'],['Latvian','lotyska|lotys|lotysska|lotyssky|lotyssko|lv'],
 ['Lithuanian','litovcanka|litovec|litovska|litovsky|litva|lt'],['Estonian','estonka|estonec|estonska|estonsky|estonsko|ee']
];
const nationalityMap=new Map(nationalities.flatMap(([en,aliases])=>[en,...aliases.split('|')].map(alias=>[normalize(alias),en])));
export const nationalityEnglish=value=>nationalityMap.get(normalize(value))||'';
const addressTerms=[
 ['Slovenská republika','Slovak Republic'],['Česká republika','Czech Republic'],['Spojené kráľovstvo','United Kingdom'],
 ['Ukrajina','Ukraine'],['Україна','Ukraine'],['Украина','Ukraine'],['Slovensko','Slovakia'],['Česko','Czechia'],
 ['Rusko','Russia'],['Poľsko','Poland'],['Maďarsko','Hungary'],['Bielorusko','Belarus'],['Nemecko','Germany'],
 ['Rakúsko','Austria'],['Taliansko','Italy'],['Španielsko','Spain'],['Francúzsko','France'],['Rumunsko','Romania'],
 ['Bulharsko','Bulgaria'],['Srbsko','Serbia'],['Chorvátsko','Croatia'],['Slovinsko','Slovenia'],['Moldavsko','Moldova'],
 ['Gruzínsko','Georgia'],['Arménsko','Armenia'],['Kazachstan','Kazakhstan'],['Turecko','Türkiye'],['Čína','China'],
 ['Záporožie','Zaporizhzhia'],['Zaporožie','Zaporizhzhia'],['Kyjev','Kyiv'],['Charkov','Kharkiv'],['Ľvov','Lviv'],
 ['mesto','city of'],['oblasť','region'],['okres','district'],['ulica','Street'],['námestie','Square'],['byt','apartment'],['budova','building']
];
const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function addressEnglish(value){
 let result=String(value??'').trim();
 for(const [source,target] of addressTerms)result=result.replace(new RegExp('(?<![\\p{L}])'+escape(source)+'(?![\\p{L}])','giu'),target);
 return result.replace(/(?<![\p{L}])ul\.(?=\s)/giu,'Street').replace(/(?<![\p{L}])b\.(?=\s*\d)/giu,'building').replace(/(?<![\p{L}])č\.(?=\s*\d)/giu,'No.');
}
const schoolNames=new Map([
 ['paneuropska vysoka skola (pevs)','Pan-European University (PEVŠ)'],['paneuropska vysoka skola','Pan-European University'],
 ['univerzita komenskeho v bratislave','Comenius University Bratislava'],['slovenska technicka univerzita v bratislave','Slovak University of Technology in Bratislava'],
 ['ekonomicka univerzita v bratislave','University of Economics in Bratislava']
]);
export function contractEnglishValues(data){
 const warnings=[];
 const nationality=String(data.nationality_en||'').trim()||nationalityEnglish(data.nationality);
 if(data.nationality&&!nationality)warnings.push('Doplň anglickú národnosť v poli Národnosť – anglicky.');
 const address=String(data.address_en||'').trim()||addressEnglish(data.address);
 if(/[\p{Script=Cyrillic}]/u.test(address)&&!data.address_en)warnings.push('Skontroluj anglické znenie adresy a doplň ho v poli Adresa – anglicky.');
 const room=String(data.room_type_en||'').trim()||String(data.room_type||'').replace(/samostatná izba/giu,'single room').replace(/dvojlôžková izba/giu,'twin room').replace(/jednolôžková izba/giu,'single room');
 const school=String(data.school_en||'').trim()||schoolNames.get(normalize(data.school))||String(data.school||'');
 return {values:{...data,nationality,address,room_type:room,school},warnings};
}
