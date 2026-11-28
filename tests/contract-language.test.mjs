import test from 'node:test';
import assert from 'node:assert/strict';
import {nationalityEnglish,addressEnglish,contractEnglishValues} from '../student-house-portal/contract-language.js';
test('Slovak nationality gender and adjective variants translate to one English value',()=>{
 for(const value of ['Ukrajinka','Ukrajinec','ukrajinská',' UKRAJINSKÁ ','UA','Ukrainian'])assert.equal(nationalityEnglish(value),'Ukrainian');
 assert.equal(nationalityEnglish('Slovenka'),'Slovak');assert.equal(nationalityEnglish('Poľka'),'Polish');
});
test('Address translates descriptors and country while retaining street identity and house number',()=>{
 assert.equal(addressEnglish('Ukrajina, mesto Záporožie, Paramonova 8'),'Ukraine, city of Zaporizhzhia, Paramonova 8');
 assert.equal(addressEnglish('ul. Ekipazhnyi 12, b. 5, Dnipro 49000, Ukrajina'),'Street Ekipazhnyi 12, building 5, Dnipro 49000, Ukraine');
 assert.equal(addressEnglish('Tomášikova 34, Bratislava, Slovensko'),'Tomášikova 34, Bratislava, Slovakia');
});
test('English fields preserve identities, translate known school names and never mutate Slovak source data',()=>{
 const source={nationality:'Ukrajinka',address:'Ukrajina, mesto Záporožie, Paramonova 8',school:'GreenApple',student_name:'Anna Kitsenko',passport_number:'GL834275',room_number:'131 A',deposit:'640'};
 const english=contractEnglishValues(source);assert.equal(english.values.nationality,'Ukrainian');assert.equal(english.values.school,'GreenApple');
 for(const key of ['student_name','passport_number','room_number','deposit'])assert.equal(english.values[key],source[key]);
 assert.equal(source.nationality,'Ukrajinka');assert.equal(english.warnings.length,0);
 assert.equal(contractEnglishValues({school:'Paneurópska vysoká škola (PEVŠ)'}).values.school,'Pan-European University (PEVŠ)');
});
test('Manual English values take precedence; unknown nationality is flagged instead of copied as English',()=>{
 const translated=contractEnglishValues({nationality:'neznáma',nationality_en:'Canadian',address:'Pôvodná',address_en:'Verified address',school_en:'Official school',room_type_en:'Twin room'});
 assert.equal(translated.values.nationality,'Canadian');assert.equal(translated.values.address,'Verified address');assert.equal(translated.values.room_type,'Twin room');assert.equal(translated.values.school,'Official school');
 const unknown=contractEnglishValues({nationality:'neznáma'});assert.equal(unknown.values.nationality,'');assert.equal(unknown.warnings.length,1);
});
