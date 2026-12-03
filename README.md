# שותפים בתהילים

אתר גיוס תהילים משותף. האתר סטטי ומתארח ב־GitHub Pages, והנתונים נשמרים ב־Firestore.

## פרסום

כל דחיפה לענף `main` בונה ומפרסמת את האתר אוטומטית (`.github/workflows/pages.yml`).
בהגדרות המאגר: Settings → Pages → Source: GitHub Actions.

כללי האבטחה (`firestore.rules`) מתעדכנים ידנית במסוף של Firebase, בלשונית Rules של Firestore.

## אפשרות חלופית: Firebase Hosting

### הקמה (פעם אחת)

1. נכנסים ל־https://console.firebase.google.com ויוצרים פרויקט חדש.
2. Build → Firestore Database → Create database (מצב production, אזור לבחירתכם).
3. Project settings → General → Your apps → מוסיפים Web app, ומעתיקים את `firebaseConfig`
   לקובץ `src/config.js`.
4. במחשב עם Node.js 20 ומעלה:

```
npm install
npx firebase login
npx firebase use --add      # בוחרים את הפרויקט שנוצר
npm run deploy              # בונה ומעלה את האתר ואת כללי האבטחה
```

בסוף תופיע כתובת בצורה `https://<project-id>.web.app`.

### פיתוח מקומי

```
npm run emulators
```

האתר יעלה בכתובת http://localhost:5000 ויעבוד מול מסד נתונים מקומי.

## מבנה הנתונים

- `campaigns/{id}` – פרטי הגיוס, שיטת החלוקה, מונים, `dmap` (מה נאמר בכל ספר) ו־`hs` (סיכום השגרירים).
- `campaigns/{id}/holders/{id}` – שגרירים, ו־`open` = המאגר הכללי למצטרפים ישירות. כל אחד מחזיק טווחי יחידות ואת מצב כל יחידה.
- `campaigns/{id}/commitments/{token}` – העמוד האישי של קורא. נקרא רק לפי מזהה, אי אפשר לקבל רשימה.
- `campaigns/{id}/joins/{id}` – רשימה ציבורית של מי שהצטרף.

יחידה שנלקחה ולא סומנה תוך 24 שעות חוזרת למאגר (נבדק בזמן הלקיחה הבאה).
כללי האבטחה נמצאים ב־`firestore.rules`.

## טקסט התהילים

`public/tehillim.json` נוצר בעזרת `tools/build-text.py` מתוך
Open Scriptures Hebrew Bible (על בסיס כתב יד לנינגרד, CC BY 4.0, נדרש קרדיט – מופיע בעמוד הקריאה).
הוסרו טעמי המקרא; הקרי בגוף הטקסט והכתיב בסוגריים.

## התחברות וניהול

- מי שפותח גיוס מתחבר עם חשבון גוגל (Firebase Authentication). קוראים ושגרירים לא מתחברים.
- בעמוד "הגיוסים שלי" (`#/my`) מי שפתח גיוס רואה את הגיוסים שלו, עורך אותם ומגדיל את היעד.
- מנהל האתר (`#/admin`) רואה את כל הגיוסים, עורך, מסתיר מדף הבית ומוחק.
  כתובת המנהל מוגדרת בשני מקומות: `ADMIN_EMAILS` ב־`src/data.js` ו־`isAdmin()` ב־`firestore.rules`.
- הגדרות חד־פעמיות ב־Firebase: להפעיל את Google ב־Authentication → Sign-in method,
  ולהוסיף את `reemba.github.io` ב־Authentication → Settings → Authorized domains.

## פרשנים וקבלה טובה

- בעמוד הקריאה, הכפתור "פרשנים" טוען מספריא (www.sefaria.org, ישירות מהדפדפן) את מצודת דוד, רש"י, מלבי"ם, רד"ק ואבן עזרא.
  כולם ברישיון נחלת הכלל או CC0. הקוד ב־`src/extras.js`.
- אחרי שמסמנים פרק כנאמר מופיעה הצעה לקבלה טובה קטנה.
