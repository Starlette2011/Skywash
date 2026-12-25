# Skywash

**Tagline:** See the next two days of air as a watercolor sky, and find a cleaner hour to go outside.

**Track:** Healthcare & Environmental

## Inspiration
Air quality apps give a number. Someone with asthma, or a parent planning recess or a walk, needs to know when to go. (Replace or extend this with your own reason for caring about it.)

## What it does
- **See it:** a five-day forecast painted as a watercolor landscape you can scrub through, where the sky changes color and far hills fade as the air gets dirtier, with heat, UV and rain
- **Plan it:** the cleanest window inside your own hours, with stricter limits for asthma and other sensitive groups
- **Fit it into real life:** checks your routine (school walk, practice) and suggests clearly cleaner times between 7 am and 9 pm
- **Act on it:** a daily to-do list for you and for everyone's air, and a comparison with WHO short-term guidelines
- **Indoors:** checks whether an air purifier is large enough for a room, using the EPA smoke rule of thumb
- **Share it:** a printable picture card for families and classrooms, calendar export, postcards and copyable summaries
- **Ask Puff:** an on-device cloud helper that answers from the forecast and sends breathing emergencies to emergency services
- **Yours:** private symptom diary with a chart and action plan note, saved places, dark mode, larger text, high contrast and offline use

## How we built it
HTML, CSS and JavaScript with no framework or build step. Forecasts and city search from Open-Meteo (CAMS ENSEMBLE data). The sky is drawn on canvas from layered, jittered translucent polygons. Puff is a small naive Bayes intent classifier with templated answers. A service worker provides offline use. Tests use Node's test runner and Playwright.

## Challenges
Keeping the chatbot from inventing health information. We chose a classifier that only picks a topic; every number comes from the forecast. A test also caught filler words like "the" making off-topic questions look relevant.

## What we learned
(Write this yourself.)

## What's next
Validation with people who have asthma and a clinician, more languages, and optional notifications.

## Limits
Forecasts are area-level model estimates, not street-level sensors. The WHO comparison uses a 24-hour forecast, so it is a guide and not an official exceedance. Comfort limits are our own simplification of US AQI categories and have not been clinically validated. Not medical advice.

## Built with
javascript, html5, css3, canvas, service-worker, open-meteo, playwright

## AI and third-party disclosure
The code, design, demo script and this draft were generated with Claude (Anthropic). Fonts: Fraunces and Nunito (SIL Open Font License). Data: Open-Meteo and CAMS ENSEMBLE. The demo video shows sample data.
