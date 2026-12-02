# Addendum for two-wheelers (read after research-brief.md)

Everything in research-brief.md applies (hard rules, JSON format, all Lessons sections). Differences for scooters and motorcycles:

- `vehicleType`: "SCOOTER" or "MOTORCYCLE". `engine.transmission`: "CVT" for scooters.
- **Schedule source:** the official owner's manual periodic maintenance chart (Yamaha publishes owner's manuals
  online; SYM and Kymco manuals are on their global/regional sites and manual libraries). Scooter charts are
  usually by km AND months, with an initial service (often at 1,000 km) and then repeating steps. Record
  `firstAtKm` for the initial service and the repeat interval separately. Read the chart's column headers.
- **Items to record (one `services` entry each, when the chart has them):** engine oil; oil filter or oil strainer
  (often a different interval from the oil); final-drive / transmission gear oil; air filter element; CVT/V-belt
  case air filter; V-belt (drive belt) inspect and replace; variator rollers / clutch inspection; spark plug;
  valve clearance check; coolant (liquid-cooled models); brake fluid; brake pads inspection; chain or belt final
  drive (TMAX has a belt); fuel filter if listed. Use ids like "oil-change", "oil-filter", "gear-oil",
  "air-filter", "v-belt", "spark-plug", "valve-clearance", "coolant", "brake-fluid".
- **Capacities** from the manual: engine oil (with / without filter), gear oil, coolant; spark plug type.
- **Israeli interval and practice:** the Israeli importer (Metro Motor for SYM and Yamaha; Ofer Avnir for Kymco)
  and Israeli garages may service on different steps from the manual (e.g. every 5,000 or 6,000 km, "small" and
  "large" services). Look for importer pages, Israeli motorcycle press (fullgaz.co.il, motopoint, walla, ynet),
  Israeli scooter garages and forums. Record what you find with source and date; do not assume.
- **Variants:** if the model is sold in several engine sizes, cover the one named in your task and say in
  `engine.note` which others exist and whether the manual chart is shared.
- **Prices:** Israeli parts shops / scooter shops that publish prices (belt, rollers, oil filter, air filter,
  spark plug, brake pads, oil). Real Israeli service prices (small service, large service, belt replacement)
  from garages or press. Known Israeli calibration from the press (2026): small scooter service 350-600 NIS,
  large service 700-1,000 NIS; verify per model if possible.
