# Skywash

**Tagline:** See the next two days of air as a watercolor sky, and find a cleaner hour to go outside.

**Track:** Healthcare & Environmental

## Inspiration
Air quality apps give a number. Someone with asthma, or a parent planning recess or a walk, needs to know when to go. (Replace or extend this with your own reason for caring about it.)

## What it does
- Paints a 48-hour air quality forecast as a watercolor sky you can scrub through
- Finds the cleanest window inside your own hours and adds it to your calendar
- Adjusts comfort limits for sensitive groups and for asthma or lung conditions
- Puff, an on-device cloud helper, answers questions from the forecast and sends breathing emergencies to emergency services
- Private symptom diary, city comparison, postcard export, dark mode, offline use

## How we built it
HTML, CSS and JavaScript with no framework or build step. Forecasts and city search from Open-Meteo (CAMS ENSEMBLE data). The sky is drawn on canvas from layered, jittered translucent polygons. Puff is a small naive Bayes intent classifier with templated answers. A service worker provides offline use. Tests use Node's test runner and Playwright.

## Challenges
Keeping the chatbot from inventing health information. We chose a classifier that only picks a topic; every number comes from the forecast. A test also caught filler words like "the" making off-topic questions look relevant.

## What we learned
(Write this yourself.)

## What's next
Validation with people who have asthma and a clinician, more languages, and optional notifications.

## Limits
Forecasts are area-level model estimates, not street-level sensors. Comfort limits are our own simplification of US AQI categories and have not been clinically validated. Not medical advice.

## Built with
javascript, html5, css3, canvas, service-worker, open-meteo, playwright

## AI and third-party disclosure
The code, design, demo script and this draft were generated with Claude (Anthropic). Fonts: Fraunces and Nunito (SIL Open Font License). Data: Open-Meteo and CAMS ENSEMBLE. The demo video shows sample data.
