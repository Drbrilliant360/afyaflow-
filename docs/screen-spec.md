# AfyaFlow | Google Stitch screen prompts

## How to use this pack

Use DESIGN.md as the shared design reference. Add the original AfyaFlow logo as the visual reference. Start with the master prompt and Batch 01 together. Continue in the same project with one numbered batch at a time. If a batch is too large, generate a single screen ID and its states at a time. Preserve the approved Today screen as the reference for later screens. For a public website first, use the master prompt with Batch 02.

## Master prompt — paste once

Design AfyaFlow, a bilingual responsive web app for adults in Tanzania. Its promise is “Everyday health and lifestyle”. Show how to choose a workout, prepare an affordable local meal or follow an existing physiotherapy plan. Design realistic, connected, high-fidelity screens with useful content. Follow the supplied DESIGN.md. Only generate the requested batch now. Do not turn an authenticated app screen into a marketing page.

For every screen, produce a desktop frame at 1440 px and a phone frame at 390 px. Name frames “ID · Screen · Desktop” and “ID · Screen · Mobile”. Include the important state variants described below. Use reusable components with clearly named states. Connect interactions where supported. Otherwise annotate the source control, destination and changed state outside the frame. Do not show route names, screen IDs, design notes or technical annotations inside the interface.

Keep the same user, food basket and day across screens. Use the fictional example Asha M., Dar es Salaam, Thursday 24 December 2026, 06:20 East Africa Time. Asha prefers Kiswahili and English, trains at home without equipment and has rice at home. Her evening meal limit is TZS 5,000 for one person. All price scenarios are illustrative. Use an independent fictional recovery profile, Neema K., for assigned care. Never merge their records. Show the clinic view as a separate authorized role. Do not assert any real partnerships or medical outcomes.

Visual shorthand if a reference is unavailable: graphite #18181B on white, canvas #FAFAFA, teal #10383A, teal wash #E7EEEE, secondary #52525B. Geist for UI, Geist Mono for figures, Fraunces for public headlines. Lucide outline icons and one curved timeline inspired by the logo’s A. Spacious editorial rhythm, thin dividers, natural Tanzanian photography. Use one primary action at a time. No emojis, gradients, tiled metric walls or fake health scores.

## Batch 01 — build the app shell and Today first

Generate A01–A03. Make A01 the visual reference for the whole project.

**A01 · Today · /today**
Desktop left rail, main area and narrow right column. At the top of the rail use the actual A emblem and AfyaFlow wordmark. Primary links in order: Today, Move, Eat, Ask, Progress. Below a divider show Calendar, Recovery and Saved. At the foot show Settings and the Asha M. account switcher. Highlight Today with a soft teal background, semibold text and selected SunMedium. The top bar shows the date, “English / Kiswahili”, a Bell labelled “Reminders” and initials AM. The phone header has the A emblem, language control, Bell and profile. The five bottom destinations never change order. Mobile secondary links live inside the profile menu. Do not duplicate navigation inside the content.

Main heading “Habari, Asha”. Supporting question “What fits your morning?” Place one wide, low panel with a naturally lit photo of an instructor in a home setting beside the text “Morning mobility”, “06:30 · 15 min · No equipment” and “You chose mornings at home.” Primary “Start session” opens M02, secondary text “Change time” opens A02. Separate link “Why this session?” reveals the matching preferences. Phone stacks title, photo, details and button with the action above the first fold.

Below, draw the day line under “Your Thursday”. Display “06:15 · Morning check-in · Done”, “06:30 · Morning mobility · Up next”, “12:30 · Plan tonight’s meal · Scheduled”, “19:00 · Evening check-in · Scheduled”. Each row opens its corresponding task. Use timetable labels with fixed-width digits. In the right column show “This week” with seven dated status markers and “2 of 3 planned sessions completed”, then “Tonight’s meal” with a small food photo, “Rice, beans and mchicha”, “Budget TZS 5,000” and “Check ingredients” to E02. Put these below the day line on phones.

**A02 · Edit today · /today/edit**
Open a right panel on desktop and a dedicated phone screen. Heading “Change your session”. Offer “Start time” with a 24-hour picker, “Time available” with 5, 10, 15, 20, 30, 45, 60 min or Custom, and “Where?” with Home, Gym, Outdoors, Office. Show the selected 15-minute session changing to “10-minute morning mobility”. Explain “The shorter routine includes its own warm-up and finish.” “Save changes” returns to A01 with 10 min shown everywhere. “Cancel” leaves the original intact. For an assigned session, duration is read-only and “Request a change” opens R03.

**A03 · Pre-session check-in**
Heading “How are you feeling?” Choose one of “Ready”, “Low energy”, “New or worsening pain”, “Unwell”. Ready opens the eligible session preview. Low energy offers an approved shorter option or “Rest today”. New symptoms pause the activity and open the reviewed support screen R02. Provide “Cancel” and preserve the schedule. A planned rest day says “Rest is on your plan” and offers “View tomorrow”. Never imply a completed check-in means medical clearance.

## Batch 02 — public website and sign-in

**W01 · Home · /**
Public navigation: logo, “How it works”, “Movement”, “Food”, “Recovery”, language switch and “Sign in”. Use a menu button on phones. On desktop, the left seven columns hold a two-line Fraunces headline “A health plan that fits your day.” Between “your” and “day” place a small rounded, type-height image of fresh greens as visual punctuation, hidden from the accessible text. Move the photo beneath the heading on mobile. Supporting copy “Choose a guided workout, plan a meal with local ingredients or follow exercises from your physiotherapist.” One filled CTA “Build my plan” opens O01. Right five columns show a clean editorial crop of an adult preparing to exercise at home and a separate caption “Dar es Salaam · Morning routine”. No text on the image.

Below the fold, show alternating demonstrations, each with a real preview of the corresponding app screen. “Only ten minutes?” shows an adjustable duration. “What’s in your kitchen?” shows a pantry checklist. “Between appointments” shows an assigned session. Then a privacy section “You choose what to share” and an accordion with “Can I use Kiswahili?”, “Can I use less data?”, “Who controls my recovery plan?” Conclude with the original full logo, Privacy, Accessibility, Contact and Sign in. No pricing, fake reviews or download badges.

**W02 · How it works · /how-it-works**
Three sequential sections connected by the day line: “Tell us what fits”, “Review your week”, “Adjust as life changes”. Each links to its in-page example. Public Movement, Food and Recovery links open W01’s matching sections. Give Recovery a clear explanation of clinician assignment. End with “Build my plan”.

**W03 · Account access · /sign-in**
Two tabs “Sign in” and “Create account”. One way in: “Mobile number” (Tanzania +255 by default, numeric keypad) and “Password” with a show/hide button. “Create account” adds “Confirm password” and a quiet “8 or more characters” rule that ticks as it is met; errors appear only after a submit. States: sending, wrong number or password (one message for both), sign-in paused after too many wrong attempts (with the wait), number already registered (offer “Sign in instead”), server unreachable (labelled offline demo). No code step, no email. Under the form: “Forgot your password? Contact AfyaFlow support to reset it.” as plain text, since there is no self-service reset. Never display a real number. Returning users land on Today. New users start onboarding and resume its last step. Add “Explore without an account” for public education only.

## Batch 03 — personalisation and consent

**O01–O07 · Set up my plan · /setup**
Design seven distinct sequential steps with a thin progress meter, “Step 2 of 7” style label, Back, Continue and “Save and exit”. Desktop uses a narrow summary rail and a 600 px form. Mobile uses one question group at a time and a safe-area action row. Preserve answers on Back. Mark optional fields. Branch around irrelevant questions without hiding the way back.

1. **O01 Language and choices.** “Karibu AfyaFlow” then “Choose your language” with English and Kiswahili. Confirm adult eligibility. Separate service terms from optional research, reminder and clinic-sharing choices. Show “Read privacy summary”. No optional boxes checked.
2. **O02 Goals.** “What would you like help with?” Multi-select icon rows “Start at the gym”, “Move at home”, “Eat within my budget”, “Return after childbirth”, “Follow a recovery plan”, “Build a routine”. Select a priority if multiple goals are chosen.
3. **O03 About you.** “What should we consider?” Adult age band, approximate region, usual daily activity and preferred language. Use location search with “Enter manually” and “Prefer not to say”. No GPS request. Explain why age and work activity matter.
4. **O04 Safety.** “Are there restrictions we should know about?” Show separate Yes / No / Unsure controls for clinician restrictions, recent treatment, childbirth and new symptoms. Ask only relevant follow-ups. Uncertain answers withhold affected suggestions. Show “Continue with general information” or “Request professional review”. Urgent responses open R02 immediately. Keep sensitive details out of summary previews.
5. **O05 Movement.** Choose days, start time, session length, facility, equipment, experience and video or illustrated low-data guidance. Show a calendar preview based on selected days. “I don’t have equipment” clears conflicting selections.
6. **O06 Food.** Choose household size, budget period “Per meal / Per day / Per week”, TZS amount, cooking access, pantry items, allergies, preferences and prescribed restrictions. “I’m unsure” keeps personalised ingredient recommendations pending. Ask “What can you usually buy nearby?”
7. **O07 Review.** “Here’s your first week”. Show editable rows for goals, available days, preferred time, food budget and reminder settings. “Why this plan?” displays the answers used. Pending clinical review appears as a locked row, never a workout suggestion. “Use this plan” opens A01. Keep any declined permissions off.

## Batch 04 — Move and virtual trainer

**M01 · Move · /move**
Tabs “For you”, “Browse”, “Saved”. One featured routine followed by compact media rows. Search “Find an exercise or routine”. Filters Duration, Place, Equipment, Experience, Language. Use real content labels “Morning mobility”, “First day at the gym”, “Desk break”, “Evening stretch”. Each row includes duration, location, equipment, instructor format and bookmark. “Clear filters” restores results. Empty search offers “Try a different duration”.

**M02 · Session preview · /move/morning-mobility**
Use a 16:9 still and separate metadata. Heading, duration, equipment, recorded instructor label, language and caption toggles, expandable “What you’ll need”, chapter sequence and “When to stop”. Choose “Video coach” or “Illustrated steps”. Primary “Check in and start” opens A03, then M03. Show “Recorded demonstration. Your movements are not being watched.” Keep a separate concept variant “3D guide” with Rotate left, Front, Side and Replay. Label it as a future preview. No implied live monitoring.

**M03 · Player · /session/active**
Dedicated focus view with exit, session title and remaining time. Desktop devotes eight columns to full-body video, four to chapter list. Phone uses video, caption and controls in order. For the shortened example show “03:20 elapsed”, “06:40 remaining”, “Step 2 of 4”, “Next up” and “Show instructions”. Large Pause, Replay, Captions, Mute and Stop. Include playing, paused, buffering and illustrated fallback. Pause freezes timer. Stop immediately halts playback and asks “Save partial session” or “Exit without saving”. “Report discomfort” opens R02. Display cue text outside video. Optional voice controls are separate from captions.

**M04 · Finish**
“Session saved” followed by actual minutes completed. Ask “How did that feel?” with Easier than expected, About right, Too hard, Pain or discomfort. Permit “Skip feedback”. Feedback never changes a prescription. “Back to today” updates A01 and P01. Remove automatic next-video play.

## Batch 05 — Eat and market planning

**E01 · Eat · /eat**
Tabs “Meals”, “My kitchen”, “Shopping list”. Hero question “What can I make tonight?” with an editable budget strip “TZS 5,000 · 1 person · Dinner”. Pantry field accepts chips for rice, onion, tomato and eggs. Show “Use what I have” and “Find meals”. Supporting filters “Ready in”, “Cooking access”, “Available nearby”. Recipe results use image-left rows. Open E02 from “Rice, beans and mchicha”. Never assign an affordability badge when prices are missing.

**E02 · Recipe and cost · /eat/rice-beans-mchicha**
Photo, portion control, time, cooking method and allergy status. Tabs “Ingredients” and “Method”. Desktop budget panel, phone inline cost summary. Show rows “Rice · Already at home”, “Cooked beans · TZS 1,600”, “Mchicha · TZS 800”, “Tomato and onion · TZS 600”, “Oil · Already at home”. Mark all as illustrative prototype prices. Show “Estimated purchases TZS 3,000”, “Remaining TZS 2,000”. Provide fields for area, observed date, quantity and price source before any verified label. “Change ingredient” opens E03. “Add to shopping list” adds only missing items and opens E04. Avoid clinical nutritional claims.

**E03 · Ingredient swap**
“Replace mchicha” shows reviewed alternatives, availability, quantity and cost difference. A selection opens a before/after summary. If price is unknown show “Total unverified” and “Enter local price”. If a restriction conflicts, disable the option with a reason. “Use replacement” updates recipe and basket. “Keep original” cancels. No automatic allergy substitutions.

**E04 · Shopping list · /eat/list**
Group by Vegetables, Protein and Pantry. Merge duplicates with compatible units. Show checkbox, item, amount, estimated price, actual spend and “Already have this”. Include “Add item”, “Edit budget” and “Save receipt total”. Show an over-budget example with “Review costs”. Keep purchase history private. Offline status explains delayed sync. Add a week planner action “Plan another meal” to P02.

## Batch 06 — Ask AfyaFlow

**Q01 · Ask · /ask**
Desktop shows conversation history, a focused conversation up to 720 px and a collapsible “Used for this answer” inspector. Phone uses a history button and source disclosures beneath each answer. Use MessagesSquare, no robot mascot. Empty heading “What would help today?” Suggestions “I only have ten minutes”, “What can I cook with rice?” and “Show my assigned exercises”. Composer “Ask in English or Kiswahili”, Send and “Clear conversation”. Explain “AfyaFlow can explain your plan. A clinician decides changes to treatment.”

**Q02 · Answer and confirmation**
Show Asha asking “Leo nina dakika kumi tu kabla ya kazi. Naweza kubadilisha ratiba?” Reply “Ndiyo. Unaweza kuchagua mazoezi ya dakika kumi au kuahirisha hadi jioni. Ungependa kufanya lipi?” Actions “Dakika 10” and “Ahirisha hadi jioni”. The first opens A02 for confirmation. The second opens the time picker. Explain the eligible source, relevant preference and review date when actually available. No invented citations. Offer “Report an issue”. Never change a plan directly from free text.

**Q03 · Uncertainty and restrictions**
Show distinct states for incomplete information, offline service, a clinical restriction and a warning sign. Ask one precise clarification at a time. When asked to increase a prescribed exercise, display “Your clinician needs to review this change” and “Request review” to R03. Urgent guidance replaces normal suggestions. Hide the composer when unsafe to continue. Keep emergency guidance available without signing in.

## Batch 07 — Recovery and clinic handoff

**R01 · Recovery · /recovery**
Use Neema K. as a separate demo account. Tabs “My plan”, “Check-ins”, “Clinic”. Show “Assigned by your physiotherapist”, last update, next review, contact hours and “View instructions”. Show locked clinician-entered duration and repetitions only when supplied. Use accurate states “No plan linked”, “Awaiting review”, “Ready”, “Paused” and “Review overdue”. Unlinked members see “Connect a clinic” and “How recovery works”. A postnatal variant asks about existing instructions and review needs. No automatic programme based on date of birth.

**R02 · Pause and help**
Non-urgent variant: “Your session is paused”, “Tell your clinician what changed”, “Save and exit”. Urgent variant: replace training controls with a high-contrast instruction “Seek urgent medical care now. Do not wait for a message from the clinic.” Provide “View emergency options” and show only verified local contact details when available. No invented numbers, release animation, return-to-workout shortcut or chatbot diagnosis. Clinical copy requires local professional approval before release.

**R03 · Request review · /recovery/review**
Show assigned activity, “What changed?”, “When did you notice it?”, optional note, consent to send and “Send to clinic”. Show recipient and response hours before confirmation. Distinguish queued, delivered, failed and reviewed. A message receipt is never medical clearance. Include “This inbox is not monitored for emergencies.”

## Batch 08 — Progress, weekly routines and reminders

**P01 · Progress · /progress**
Tabs “Week”, “Month”, “Milestones”. Display “2 of 3 planned sessions completed”, then a seven-day chart distinguishing done, planned, rest, skipped and unrecorded. Provide a “View as list” equivalent. Use actual counts, dates and units. “What helped this week?” allows a note. Show “Weekly streak · 3 weeks” with “How it works”. Rest protects consistency. “Pause streak” is available without penalty. Missed week message “Pick a day to return” opens P02. Never rank people by symptoms, body weight or exercise volume.

**P02 · Calendar · /calendar**
Week / Month toggle, previous and next, “Today”, “Add activity”. Desktop week is a Mon–Sun planner with rows for Morning, Afternoon and Evening. Mobile is a single dated agenda. Selecting an item opens View, Move, Skip or Mark as done. Offer keyboard-friendly “Move to date” in addition to dragging. A clinician-locked activity links to R03. Recurrence options “Once”, “Selected days”, “Every week”, “Every month”. When editing recurring items ask “Only this one” or “This and future items”. Preview conflicts before saving. Reflect changes on A01.

**P03 · Monthly recap**
Design a clean share preview with the A emblem, month, completed sessions and chosen milestones such as “First week back”. Include “Hide my name”, “Choose what to share” and “Save privately”. Default to private. Explicitly exclude clinical records, symptoms, exact location and costs. A friend challenge variant uses a private invitation with Preview, Accept and Leave. Avoid public leaderboards. Label all future social features as separate concept variants.

**P04 · Reminders · /reminders**
Upcoming / History. Add reminders for workouts, meals, clinic reviews and weekly planning. Select local time, day, quiet hours and notification permission. Actions “Snooze 10 min”, “Reschedule”, “Turn off”. Lock-screen preview reads “Your AfyaFlow reminder is ready.” Denied permission keeps the in-app schedule working. Avoid duplicate prompts.

## Batch 09 — Saved, settings and bilingual states

**S01 · Saved · /saved** — Routines, Meals, Guides. Use search, remove bookmark, data size and “Available offline”. Distinguish a downloaded demonstration from an active prescription. Expired care instructions cannot start offline. Empty copy “Bookmark a routine or meal to find it here.” Actions “Browse routines” and “Explore meals”.

**S02 · Profile and settings · /settings** — Account, Goals and schedule, Language, Notifications, Low data, Accessibility, Privacy and sharing, Help, Sign out. Make language persistent across the app. Use labelled switches for reduced motion, captions and low data. Preview preferences before saving. Show “Changes saved” and return to the original screen. On mobile add shortcuts for Calendar, Recovery and Saved.

**S03 · Privacy and sharing** — Each clinic connection shows recipient, fields shared and review date. Include “Review access”, “Stop sharing”, “Request a copy”, “Correct information” and “Request account deletion”. Require confirmation and explain the impact. Keep notification permission separate from clinical sharing. Provide “Cancel” at every destructive step.

**S04 · Kiswahili layout variants** — Render A01, A02, M03 and E02 entirely in Kiswahili. Use these initial translations consistently and allow space for fluent-speaker review.

| English | Kiswahili |
|---|---|
| Today / Move / Eat / Ask / Progress | Leo / Mazoezi / Lishe / Uliza / Maendeleo |
| Calendar / Recovery / Saved | Ratiba / Urejeshaji wa afya / Vilivyohifadhiwa |
| Morning mobility | Mazoezi mepesi ya asubuhi |
| Start session / Change time | Anza mazoezi / Badili muda |
| Pause / Continue / Stop | Sitisha / Endelea / Maliza |
| Check ingredients / Shopping list | Angalia viungo / Orodha ya manunuzi |
| Save changes / Cancel | Hifadhi mabadiliko / Ghairi |
| No equipment / At home | Bila vifaa / Nyumbani |
| Why this plan? | Kwa nini ratiba hii? |

## Batch 10 — physiotherapist workspace

**C01 · Clinic overview · /clinic**
Separate authorized layout, no consumer bottom bar. Left menu “Overview”, “Patients”, “Programmes”, “Reviews”, “Appointments”, “Messages”, “Settings”. Show clinic name as “Demo clinic”. Primary area is a review queue with columns Patient, Reason, Last update, Assigned to, Status, Action. Filter by Needs review, Overdue and All. Sort urgent flags above routine work. “Open review” leads to C02. Right panel shows clinic hours and unassigned follow-ups. On phones use labelled stacked rows. No clinical details on sign-out or unauthorized screens.

**C02 · Patient record · /clinic/patients/neema**
Header “Neema K.”, identity confirmation and access status. Tabs “Summary”, “Plan”, “Check-ins”, “Messages”, “History”. Display consent scope and dated patient-reported entries separately from clinician notes. Right panel “Next action” offers “Review plan”, “Request follow-up”, “Record decision”. Include access revoked, read-only and conflict states. Never expose another patient’s data through Back.

**C03 · Programme editor**
Search the reviewed exercise library, preview a demonstration, select an exercise and edit clinician-only fields for instructions, duration, repetitions, restrictions, stop instructions and review date. Use a numbered sequence with Move up / Move down. Right column shows “Patient preview”. Required actions “Save draft”, “Check plan”, “Approve and assign”. Show validation, version history, reason for change and explicit confirmation. An updated plan retires the previous version and refreshes R01. Never generate treatment recommendations in the editor.

**C04 · Reviews and appointments**
Show patient requests with time received, owner and status. Actions “Assign reviewer”, “Open patient”, “Propose follow-up”, “Send message”, “Close with note”. Appointments use local date and time, format, availability and confirmation. Separate routine messages from urgent escalation. Clearly show out-of-hours state. Add a failed-delivery action “Retry”. Do not mark a draft as sent.

## Batch 11 — prototype connections and final inspection

Reuse existing components and frames. Connect these journeys. When a route is missing, add the smallest necessary state instead of inventing a new top-level destination.

1. Home → Build my plan → survey → review → Today → change 15 min to 10 min → preview → check-in → player → finish → Today with completed session → Progress.
2. Today → tonight’s meal → change ingredient → unknown price → enter price → check revised total → add to list → mark purchased → record spend.
3. Ask → Kiswahili ten-minute suggestion → confirm change → calendar updated. Cancel preserves original time.
4. Recovery → assigned plan → report difficulty → request review → clinic queue → patient record → clinician approval → updated plan. Switch roles only through an explicit prototype demo entry outside the member UI.
5. New warning sign → activity stopped → immediate help. Confirm that no ordinary recommendation, reminder or streak prompt overrides this screen.
6. Offline → read saved guide → edit a nonclinical note → reconnect → sync or resolve conflict. A queued clinical message remains visibly unsent.
7. Mobile profile → language → Kiswahili → return to the same route → verify long labels, focus, safe areas and text zoom.

Create one final component reference frame outside the app showing typography, colour tokens, Lucide icons, all button states, form validation, day-line markers, budget calculations, privacy controls and the five recovery statuses. Inspect each route at 320, 390, 768, 1024 and 1440 px. Check that each interactive control has a destination, state change or reason it is disabled. Verify that all prototype data stays consistent across views. Keep final screens free of designer annotations and placeholder copy.
