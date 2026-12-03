// ספריית ביטויים רגולריים שהמאגר מצרף רק לסוג שאילתות שהאתר לא משתמש בו. מחליפים בריק כדי לחסוך משקל.
export const RE2JS = { compile() { throw new Error('regex queries are not used on this site'); } };
export default {};
