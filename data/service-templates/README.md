# איסוף נתוני טיפולים – מדריך לצוות

כל אחד אוסף נתוני טיפולים ל־**2 דגמים** מתוך חוברת הטיפולים או ספר הרכב של היצרן.
הנתונים האלה הם הבסיס של מנוע הטיפולים, ולכן הם חייבים להיות **מדויקים ומבוססי מקור**.

## הדגמים

אלה 10 הדגמים של ה־MVP (7 רכבים ו־3 קטנועים). **החלוקה מי אוסף מה נקבעת בקבוצת הוואטסאפ.**

| # | דגם | סוג | שנתונים |
|---|---|---|---|
| 1 | Toyota Corolla Hybrid | רכב | 2019–2024 |
| 2 | Kia Picanto | רכב | 2017–2024 |
| 3 | Hyundai Tucson | רכב | 2021–2024 |
| 4 | Kia Sportage | רכב | 2022–2024 |
| 5 | Skoda Octavia | רכב | 2020–2024 |
| 6 | Mazda 3 | רכב | 2019–2024 |
| 7 | Mitsubishi Outlander | רכב | 2019–2023 |
| 8 | Kymco Movie 125 | קטנוע | לפי החוברת |
| 9 | Honda ADV 350 | קטנוע | לפי החוברת |
| 10 | Yamaha NMAX 125 | קטנוע | לפי החוברת |

> מומלץ לקחת דגם שיש לכם או למשפחה – כך החוברת כבר אצלכם.
> אם דגם מגיע בכמה מנועים (בנזין / היברידי / דיזל), בחרו את הגרסה הנפוצה בישראל וציינו אותה בשדה `engine`.
> את שמכם ממלאים בשדה `collectedBy` בתוך קובץ ה־JSON.

## איפה מוצאים את המידע

1. **חוברת הטיפולים / ספר הרכב** (Owner's Manual / Maintenance Schedule) – המקור המועדף.
2. **אתר היבואן או היצרן** – הרבה יצרנים מפרסמים את ספר הרכב כ־PDF.
3. **מוסך מורשה של היבואן** – אפשר לבקש את טבלת הטיפולים.

## איך משתמשים ב־AI (ומה אסור)

- ✅ מותר: להעלות ל־AI את ה־PDF של החוברת ולבקש ממנו לחלץ את טבלת הטיפולים לפורמט ה־JSON.
- ✅ מותר: לבקש ממנו לתרגם או לסדר את הנתונים.
- ❌ אסור: לבקש מה־AI "מה לוח הטיפולים של X" בלי לתת לו את החוברת. מודלים ממציאים מרווחי טיפול ומק"טים בביטחון מלא.
- ✔️ **חובה:** אחרי שה־AI חילץ, לעבור על כל ערך מול החוברת עצמה, ורק אז לשנות `"verified": true`.

## מה לאסוף לכל טיפול

| שדה | הסבר |
|---|---|
| `id` | מזהה קצר באנגלית, למשל `oil-change`, `brake-fluid`, `spark-plugs` |
| `name` | שם הטיפול בעברית |
| `intervalKm` | כל כמה ק"מ (למשל 15000) |
| `intervalMonths` | כל כמה חודשים (למשל 12). הטיפול מגיע לפי מה שקורה **קודם** |
| `firstAtKm` | אם הטיפול הראשון שונה מהשאר (למשל טיפול הרצה ב־1000 ק"מ). אחרת `null` |
| `actions` | רשימת פעולות לביצוע |
| `parts` | חלפים: שם, מק"ט אם מופיע, כמות ומפרט (למשל סוג שמן) |
| `costMin` / `costMax` | טווח מחיר בש"ח לטיפול כולו (חלפים + עבודה) |
| `costSource` | מאיפה המחיר: מחירון יבואן, הצעת מחיר ממוסך, חשבונית וכו'. אם אין מקור, השאירו 0 ושדה ריק |
| `notes` | הערות מחקר לצוות, באנגלית, עם מזהי מקורות. **לא מוצגות למשתמש** |
| `noteHe` | הערה קצרה למשתמש, בעברית. זה הטקסט שהאפליקציה מציגה. כשהנתון הוא הערכה, להתחיל ב"הערכה:" |

טיפולים שחשוב לכסות (אם מופיעים בחוברת): שמן ומסנן, מסנן אוויר, מסנן מזגן, נוזל בלמים, מצתים, נוזל קירור, רצועת טיימינג/עזר, נוזל גיר, רפידות ודיסקים (בדיקה), צמיגים (בדיקה/רוטציה).
לקטנועים גם: רצועת הנעה (CVT), גלגלות, שמן גיר סופי, מסנן אוויר של המשנק.

## איך מגישים

1. העתיקו את `_template.json` לקובץ חדש בשם `make-model.json` באותיות קטנות, למשל `toyota-corolla-hybrid.json`.
2. מלאו לפי הדוגמה ב־`_example.json` (הדוגמה מראה את המבנה בלבד – המספרים בה לא אמיתיים).
3. מלאו את `source` במדויק: שם החוברת, מהדורה, עמודים, וקישור אם יש.
4. פתחו branch בשם `data/<model>` ו־PR. מי שאחראי על מסד הנתונים עובר על הקבצים.

## Checklist לפני PR

- [ ] כל הערכים נבדקו מול החוברת
- [ ] `source` מלא (מסמך + עמודים)
- [ ] `verified` שונה ל־`true`
- [ ] הקובץ הוא JSON תקין (אפשר לבדוק ב־jsonlint.com)
- [ ] אין ערכים שהמצאתם או שה־AI המציא

## Collected data (December 2026)

The folder now holds 27 files: 26 for the 25 most common vehicles in Israel (19 cars, 6 scooters), plus the i20 1.0 T-GDi (2019-2020), added on 2026-12-13. `INDEX.md` lists every file with its state. The files use a richer format than `_template.json`:

| Field | Meaning |
|---|---|
| `status` | One line: how solid the file is and what is open |
| `verified` | `false` for every file until checked against a real service booklet |
| `israelInterval` | The service steps in Israel: `km`, `months`, optional `firstAtKm`, source and note |
| `sources` | Every source with an id; services refer to them in `sourceIds` |
| `services[].intervalKm` / `intervalMonths` / `firstAtKm` | Any of them can be `null`. Both intervals `null` means "no official interval: ask the garage" |
| `services[].sourcesCount` | How many sources confirm that item |
| `services[].parts[]` | Part, quantity, shop prices as shown (`priceMin`, `priceMax`, `priceBasis`) and the total for the service (`totalMin`, `totalMax`) |
| `services[].cost` | Estimated cost (cars only): parts + labour, separately for independent and authorized garages. See `_pricing-assumptions.json` |
| `realServicePrices` | Real Israeli prices found (garage price lists, importer tables, press), with date and source |
| `importerPartPrices` | Official importer part prices where found |
| `importerStandardTimes` | Standard labour times printed on an importer's service plan (hours per service step and per job), where the importer publishes one |
| `missing` | What is still not known |

Rules: do not edit intervals or prices by hand or with AI. A value changes only with a service-booklet photo, an invoice or an importer document, and the source is added to `sources`.

Shared files (names start with `_`, not loaded into the app): `_pricing-assumptions.json` (hourly rates and labour-time assumptions), `_community-prices.json` (prices customers reported on Midrag), `_galgalim-service-quotes.json` (price ranges per model, year and service step shown on Galgalim), `_registry-samples.json` (registry rows used by the matching tests).

How the data was collected and checked: see `docs/data-collection-method.md`.
