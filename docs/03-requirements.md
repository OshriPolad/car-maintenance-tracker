# דרישות המערכת: מערכת לניטור טיפולים לרכב ולאופנוע

מסמכים קשורים: [הצעה](01-proposal.md) · [תכן](04-design.md) · [Backlog](https://github.com/users/OshriPolad/projects/1) · תרשים ה-Use Case: [diagrams/use-case-diagram.png](diagrams/use-case-diagram.png) · תרשים הרצף של הסיפור המרכזי: [diagrams/sequence-diagram.png](diagrams/sequence-diagram.png)

## 1. סקירת המערכת והקשר להגשה
**Car Maintenance Tracker** היא אפליקציית ווב (Mobile-First PWA) למעקב אחר תחזוקת רכבים ואופנועים בישראל. המערכת מאפשרת למשתמשים להירשם ולהתחבר, להוסיף רכב באמצעות מספר רישוי הנשלף ממאגרי `data.gov.il` (עם שמירה במטמון ב-PostgreSQL ותאריך תוקף טסט `testValidUntil`), לעדכן קילומטראז', לצפות בטיפול הבא הנדרש (חלקים, פעולות וטווח עלות משוער) לפי קילומטראז' וזמן, לתעד היסטוריית טיפולים והוצאות, ולקבל תזכורות. תכונות מוסכים/עסקים, OCR לקבלות, התראות Push/SMS, אפליקציה נייטיבית, OBD ותשלומים אינן חלק מ-MVP זה.

---

## 2. סיפורי משתמש (User Stories) ובדיקות קבלה

> **סיפור משתמש מרכזי:** **US-02 — הוספת רכב לפי מספר רישוי וצפייה בנתוני רישוי וטסט** (האינטראקציה המרכזית שמחברת את נתוני הרכב במערכת לתכנון התחזוקה ולתזכורות).

### US-01: הרשמה והתחברות למערכת
* **סיפור משתמש:** As a **registered or new vehicle owner (`PRIVATE` / `BUSINESS`)**, I want to **register an account and log in with JWT authentication**, so that **my vehicles, mileage updates, maintenance history, and reminders remain private and associated with my account**.
* **בעברית:** כבעל רכב, אני רוצה להירשם ולהתחבר, כדי שהרכבים, ההיסטוריה והתזכורות שלי יישארו פרטיים ומשויכים לחשבון שלי.
* **בדיקות קבלה:**
  1. **הרשמה תקינה:** הזנת אימייל תקין וסיסמה בטווח המותר יוצרת משתמש חדש במערכת ומחזירה טוקנים תקינים (`access` ו-`refresh`).
  2. **אימייל כפול / קלט לא תקין:** ניסיון להירשם עם אימייל שכבר קיים או סיסמה חלשה/לא תקינה נדחה בשגיאת ולידציה/קונפליקט ואינו יוצר חשבון כפול.
  3. **התחברות ורענון טוקן:** התחברות עם פרטים נכונים מאפשרת גישה לנקודות מוגנות; סיסמה שגויה נדחית ב-`401`; שימוש חוזר ב-`refresh token` שבוטל מזוהה ונחסם.

### US-02 [סיפור מרכזי]: הוספת רכב לפי מספר רישוי ובדיקת פרטים
* **סיפור משתמש:** As a **logged-in vehicle owner**, I want to **enter a license plate number to look up vehicle details (including `testValidUntil`) and save the vehicle to my garage with its current mileage**, so that **I can track maintenance and upcoming test dates without manually typing all vehicle specifications**.
* **בעברית:** כבעל רכב מחובר, אני רוצה להקליד מספר רישוי ולקבל את פרטי הרכב אוטומטית, כדי לעקוב אחרי הטיפולים והטסט בלי להקליד את מפרט הרכב בעצמי.
* **בדיקות קבלה:**
  1. **שליפה והוספה תקינה:** עבור משתמש מחובר המזין מספר רישוי תקין (למשל `220-12-602`) וקילומטראז' תקין, המערכת מנרמלת את הלוחית, מחזירה פרטי רכב (`make`, `model`, `year`, `vehicleType`, `fuelType`, `testValidUntil`) ושומרת את הרכב בבעלות המשתמש.
  2. **שימוש במטמון (Cache) ו-Fallback:** חיפוש חוזר לאותה לוחית בתוך 30 יום מוגש מהמטמון ב-DB ללא קריאה חיצונית ל-`data.gov.il`; אם `data.gov.il` נכשל וקיימת רשומה ישנה במטמון, מוחזרים הנתונים השמורים במקום שגיאת שרת `502`.
  3. **לוחית לא קיימת / בקשה לא מאומתת / לוחית כפולה:** פנייה ללא טוקן נדחית ב-`401`; לוחית שלא נמצאה במאגרים מחזירה `404` ולא נשמרת במטמון; הוספת אותה לוחית פעמיים לאותו משתמש נדחית ב-`409`.

### US-03: עדכון קילומטראז' של רכב
* **סיפור משתמש:** As a **vehicle owner**, I want to **update my vehicle's current odometer reading (`currentKm`)**, so that **next-service calculations reflect the actual usage of my vehicle**.
* **בעברית:** כבעל רכב, אני רוצה לעדכן את הקילומטראז', כדי שחישוב הטיפול הבא ישקף את השימוש האמיתי ברכב.
* **בדיקות קבלה:**
  1. **עדכון תקין:** בעל רכב שמעדכן `currentKm` לערך תקין רואה את הערך המעודכן ואת `kmUpdatedAt` החדש בפרטי הרכב.
  2. **מניעת IDOR:** משתמש אחר שאינו הבעלים של הרכב אינו יכול לעדכן את הקילומטראז' שלו ומקבל `404`.
  3. **קלט לא תקין:** ערך קילומטראז' שלילי או חורג מהמגבלה נדחה ב-`400` ואינו משנה את הנתון הקיים.

### US-04: צפייה בטיפול הבא הנדרש (חלקים, פעולות ועלות משוערת)
* **סיפור משתמש:** As a **vehicle owner**, I want to **view the next scheduled maintenance items based on my vehicle template, service history, current mileage, and current date**, so that **I know what actions and parts are needed and what estimated cost range to expect**.
* **בעברית:** כבעל רכב, אני רוצה לראות את הטיפולים הבאים לפי הדגם, ההיסטוריה, הקילומטראז' והתאריך, כדי לדעת אילו פעולות וחלקים נדרשים ואיזה טווח מחיר לצפות.
* **בדיקות קבלה:**
  1. **חישוב לפי ק"מ וזמן:** כאשר הרכב מתקרב למרווח הקילומטראז' או הזמן של פריט בתבנית השירות (או חרג ממנו), הפריט מופיע בטיפול הבא עם סטטוס מתאים (`ok` / `due-soon` / `overdue`), פעולות, חלקים וטווח עלות (`costMin`–`costMax`).
  2. **התחשבות בהיסטוריית טיפולים:** טיפול שכבר בוצע ותועד בהיסטוריה מחשב את המועד הבא ביחס למועד/קילומטראז' של הביצוע האחרון.
  3. **כשאין נתון, לא מנחשים:** רכב שאין לו תבנית מקבל הודעה ברורה שהדגם עדיין לא נתמך; טיפול שאין לו מרווח מאומת מופיע תחת "כדאי לשאול במוסך" ולא עם מועד מומצא; רכב בלי היסטוריה מחושב בהנחה שטופל בזמן, וההנחה מוצגת למשתמש.

### US-05: תיעוד היסטוריית טיפולים והוצאות
* **סיפור משתמש:** As a **vehicle owner**, I want to **record completed services and maintenance expenses on my vehicle and view past records**, so that **I have an organized log of what was done and how much I spent**.
* **בעברית:** כבעל רכב, אני רוצה לתעד טיפולים שבוצעו והוצאות ולראות רשומות קודמות, כדי שיהיה לי יומן מסודר של מה נעשה וכמה שילמתי.
* **בדיקות קבלה:**
  1. **רישום רשומת טיפול והוצאה:** הוספת רשומת טיפול (תאריך, ק"מ, סוג טיפול, עלות והערות) לרכב בבעלות המשתמש שומרת אותה ומציגה אותה ברשימת ההיסטוריה של הרכב.
  2. **הרשאות:** ניסיון לתעד או לצפות בהיסטוריית טיפולים של רכב שאינו שייך למשתמש נדחה.

### US-06: קבלת תזכורות תחזוקה, טסט ועדכון קילומטראז'
* **סיפור משתמש:** As a **vehicle owner**, I want to **receive timely email reminders for upcoming services, annual test (`טסט`) expiration, insurance renewal, or periodic mileage updates**, so that **I do not miss important maintenance deadlines**.
* **בעברית:** כבעל רכב, אני רוצה לקבל תזכורות בדוא"ל לפני טיפול, טסט, חידוש ביטוח או עדכון קילומטראז', כדי לא לפספס מועדים חשובים.
* **בדיקות קבלה:**
  1. **יצירת תזכורת וסטטוס:** רכב שעומד בתנאי התזכורת יוצר רשומת `Reminder` (`PENDING` / `SENT`) עם יעד (`dueDate` / `dueKm`) וסוג תזכורת (`SERVICE`, `TEST`, `INSURANCE`, `UPDATE_KM`).
  2. **מניעת כפילויות וטיפול בכשל שליחה:** תזכורת שכבר נשלחה אינה נשלחת בכפילות שלא לצורך, וכשל זמני בשליחת מייל מאפשר ניסיון חוזר (retry).

---

## 3. תרחיש שימוש (Use Case): הוספת רכב לפי מספר רישוי

* **שם ומטרה (Name & Goal):** הוספת רכב קיים לחשבון המשתמש — לאפשר למשתמש מחובר לאתר פרטי רכב לפי מספר רישוי ולשמור את הרכב במערכת עם הקילומטראז' הנוכחי שלו.
* **שחקן (Actor):** בעל רכב מחובר (Authenticated Vehicle Owner).
* **תנאי מוקדם (Precondition):** המשתמש מחובר למערכת עם טוקן גישה תקף.
* **אירוע מתחיל (Trigger):** המשתמש בוחר להוסיף רכב, מזין מספר רישוי וקילומטראז' נוכחי ושולח את הבקשה.

### רצף הצעדים הראשי (Main Flow)
1. השחקן מזין בממשק מספר רישוי וקילומטראז' נוכחי ומבקש להוסיף את הרכב.
2. המערכת מאמתת את זהות השחקן ואת תקינות פורמט הקלט (מספר רישוי וערך קילומטראז').
3. המערכת מנרמלת את מספר הרישוי ובודקת אם קיימים נתוני רישוי תקפים במטמון עבור מספר זה.
4. מאחר שאין רשומה תקפה במטמון, המערכת פונה לשירות הרישוי החיצוני (`data.gov.il`), מאתרת את פרטי הרכב (כולל תאריך תוקף טסט אם קיים), שומרת אותם במטמון ל-30 יום וממפה אותם לנתוני הרכב.
5. המערכת בודקת שהלוחית אינה רשומה כבר עבור אותו משתמש, שומרת את הרכב החדש בבעלות השחקן עם הקילומטראז' שנמסר, ומציגה לו את הרכב שנוסף.

### זרימה חלופית אחת (Alternative Flow)
* **חלופה בצעד 3 / צעד 4: מספר רישוי לא נמצא במאגרי הרישוי**
  * **תנאי מעבר:** בצעד 4 מספר הרישוי המנורמל אינו קיים במאגרי הרכבים והאופנועים של `data.gov.il`.
  * **תגובת המערכת:** המערכת דוחה את הבקשה ומציגה לשחקן הודעה ברורה שמספר הרישוי לא נמצא במאגר. הרכב אינו נשמר במערכת, התוצאה אינה נשמרת במטמון, והקילומטראז' שהוזן נשאר על המסך כדי שהשחקן יוכל לתקן את מספר הרישוי ולנסות שוב, או לבטל את הפעולה ולסיים.

---

## 4. Backlog

ה-Backlog של הפרויקט מנוהל בלוח GitHub Projects, שבנוי מ-GitHub Issues. לכל משימה יש כותרת, עדיפות (תווית `priority: must / should / could`), ספרינט (Milestone), אחראי וקישור לסיפור המשתמש שהיא משרתת.

* **לוח ה-Backlog (GitHub Projects):** <https://github.com/users/OshriPolad/projects/1>
* **ה-Backlog כרשימה:** <https://github.com/OshriPolad/car-maintenance-tracker/issues?q=is%3Aissue+label%3Abacklog+sort%3Acreated-asc>
* **משימות פתוחות בלבד:** <https://github.com/OshriPolad/car-maintenance-tracker/issues?q=is%3Aissue+is%3Aopen+label%3Abacklog>
* **לפי ספרינט:** <https://github.com/OshriPolad/car-maintenance-tracker/milestones>

**כללי העדיפות:** Must הוא מה שבלעדיו הסיפור המרכזי והטיפול הבא לא עובדים מקצה לקצה. Should הוא מה שמשלים את ה-MVP שהוגדר בהצעה. Could נדחה ראשון אם הזמן לא מספיק.

### משימות פתוחות

| # | משימה | עדיפות | ספרינט | אחראי | סיפור | מצב |
|---|---|---|---|---|---|---|
| [#57](https://github.com/OshriPolad/car-maintenance-tracker/issues/57) | התאמת רכב לתבנית טיפולים, כולל היברידיים, וכלל "אין היסטוריה" | Must (חובה) | 3 | אילי | US-04 | בעבודה |
| [#58](https://github.com/OshriPolad/car-maintenance-tracker/issues/58) | API: הטיפולים הבאים ותיעוד טיפול שבוצע | Must (חובה) | 3 | רועי | US-04, US-05 | בעבודה |
| [#59](https://github.com/OshriPolad/car-maintenance-tracker/issues/59) | עמוד הרכב: הטיפולים הבאים, תיעוד טיפול והיסטוריה | Must (חובה) | 3 | ליאור | US-03, US-04, US-05 | בעבודה |
| [#60](https://github.com/OshriPolad/car-maintenance-tracker/issues/60) | הקשחה: הגבלת קצב גלובלית, לוג אירועי אבטחה וניקוי נתונים ב-Sentry | Should (חשוב) | 3 | אושרי | - | בעבודה |
| [#61](https://github.com/OshriPolad/car-maintenance-tracker/issues/61) | תזכורות בדוא"ל: טיפול, טסט ועדכון קילומטראז' | Should (חשוב) | 4 | דניאל | US-06 | מתוכנן |
| [#62](https://github.com/OshriPolad/car-maintenance-tracker/issues/62) | עמוד בית אמיתי ובדיקת E2E של הזרימה המלאה | Should (חשוב) | 4 | אושרי, ליאור | US-01, US-02 | מתוכנן |
| [#63](https://github.com/OshriPolad/car-maintenance-tracker/issues/63) | אימות נתוני הטיפולים מול ספרי רכב וחשבוניות | Should (חשוב) | 4 | כל הצוות | US-04 | מתוכנן |
| [#64](https://github.com/OshriPolad/car-maintenance-tracker/issues/64) | בדיקת מדדי ההצלחה עם משתמשים אמיתיים | Should (חשוב) | 4 | אושרי | - | מתוכנן |
| [#65](https://github.com/OshriPolad/car-maintenance-tracker/issues/65) | הרחבת כיסוי הדגמים ל-40 כלי רכב | Could (רצוי) | 4 | אושרי | US-04 | מתוכנן |
| [#66](https://github.com/OshriPolad/car-maintenance-tracker/issues/66) | סיכום הוצאות שנתי לרכב | Could (רצוי) | 4 | טרם שובץ | US-05 | מתוכנן |

### משימות שהושלמו

| # | משימה | עדיפות | ספרינט | אחראי | סיפור | מצב |
|---|---|---|---|---|---|---|
| [#43](https://github.com/OshriPolad/car-maintenance-tracker/issues/43) | תשתית הפרויקט: monorepo, CI והגנה על main | Must (חובה) | 1 | אושרי | - | בוצע (#4, #11) |
| [#44](https://github.com/OshriPolad/car-maintenance-tracker/issues/44) | סכמת בסיס הנתונים וטיפוסים משותפים | Must (חובה) | 1 | אילי | US-02, US-04, US-05 | בוצע (#5) |
| [#45](https://github.com/OshriPolad/car-maintenance-tracker/issues/45) | הרשמה והתחברות עם JWT ורוטציית refresh token | Must (חובה) | 1 | רועי, אושרי | US-01 | בוצע (#9, #10) |
| [#46](https://github.com/OshriPolad/car-maintenance-tracker/issues/46) | שליפת פרטי רכב לפי מספר רישוי מ-data.gov.il | Must (חובה) | 1 | דניאל | US-02 | בוצע (#6) |
| [#47](https://github.com/OshriPolad/car-maintenance-tracker/issues/47) | מסכי התחברות, הרשמה ורשימת הרכבים | Must (חובה) | 1 | ליאור | US-01, US-02 | בוצע (#23) |
| [#48](https://github.com/OshriPolad/car-maintenance-tracker/issues/48) | פריסה לאוויר: Render, Vercel, Neon ו-Sentry | Must (חובה) | 1 | אושרי | - | בוצע (#7, #37) |
| [#49](https://github.com/OshriPolad/car-maintenance-tracker/issues/49) | Vehicles API עם הרשאות לפי משתמש | Must (חובה) | 2 | רועי | US-02, US-03 | בוצע (#29) |
| [#50](https://github.com/OshriPolad/car-maintenance-tracker/issues/50) | הקשחת שליפת הלוחית: אימות, הגבלת קצב ומטמון 30 יום | Must (חובה) | 2 | דניאל | US-02 | בוצע (#35) |
| [#51](https://github.com/OshriPolad/car-maintenance-tracker/issues/51) | ולידטור וטוען לתבניות הטיפולים, ושדרוג מנוע הטיפולים | Must (חובה) | 2 | אילי | US-04 | בוצע (#30) |
| [#52](https://github.com/OshriPolad/car-maintenance-tracker/issues/52) | אימות אמיתי בצד הלקוח וזרימת הוספת רכב | Must (חובה) | 2 | ליאור | US-01, US-02 | בוצע (#39) |
| [#53](https://github.com/OshriPolad/car-maintenance-tracker/issues/53) | מודל איומים, כותרות אבטחה ובדיקת עשן בדפדפן | Must (חובה) | 2 | אושרי | - | בוצע (#26, #38) |
| [#54](https://github.com/OshriPolad/car-maintenance-tracker/issues/54) | נתוני טיפולים ל-26 כלי הרכב הנפוצים בישראל | Must (חובה) | 2 | אושרי | US-04 | בוצע (#25, #27) |
| [#55](https://github.com/OshriPolad/car-maintenance-tracker/issues/55) | שמות היצרנים והדגמים כפי שהם רשומים במאגר הרישוי | Must (חובה) | 3 | דניאל, אושרי | US-04 | בוצע (#41) |
| [#56](https://github.com/OshriPolad/car-maintenance-tracker/issues/56) | טיפוסי API משותפים לספרינט 3 | Must (חובה) | 3 | רועי | US-04, US-05 | בוצע (#42) |

**תהליך העבודה:** כל משימה מבוצעת בענף נפרד ונכנסת ל-`main` רק דרך Pull Request, עם אישור של חבר צוות אחר וחמש בדיקות אוטומטיות ירוקות. פירוט התפקידים ב-[04-design.md](04-design.md#7-חלוקת-החלטות-ומשימות), וההנחיות לכל ספרינט ב-[`docs/ai-prompts/`](ai-prompts).
