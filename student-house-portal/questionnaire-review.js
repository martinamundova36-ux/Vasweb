// An internal reception import is an explicit staff decision, never a student submission.
export const RECEPTION_IMPORT='Import recepciou – schválený interný dotazník';
export function questionnaireState(answers,review){
 if(!answers)return 'missing';
 const submitted=Date.parse(answers.student_submitted_at||'');
 const reviewed=Date.parse(review?.requested_at||'');
 const changed=Date.parse(answers.updated_at||answers.created_at||'');
 const internal=review?.review_status==='approved'&&review.correction_reason===RECEPTION_IMPORT&&!Number.isFinite(submitted)&&Number.isFinite(reviewed)&&Number.isFinite(changed)&&changed<=reviewed;
 if(internal)return 'internal';
 if(!Number.isFinite(submitted))return 'missing';
 if(!review||!Number.isFinite(reviewed)||submitted>reviewed)return 'pending';
 return review.review_status==='approved'?'approved':'returned';
}
