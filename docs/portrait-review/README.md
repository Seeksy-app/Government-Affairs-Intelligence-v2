# Journalist photo review

Run from repository root with tsx. No production job runs or paid API is required.

- `tsx script/photo-coverage.ts --firm ID` runs in an authorized operator environment with database access. This audits a single firm’s complete Media Directory before pagination. It never sends its inventory to a provider. Append `--discover` to search for missing public bylines, optionally followed by a local offline model name. Only public byline names go to Openverse. Keep stdout private. Provider metadata is cached for seven days per outlet and name in ~/.ga-photo-review, outside the repository. Rerun after rate limits reset. No job runs during end-user searches.

- `tsx script/photo-coverage.ts` audits the fixed public review list, including the broadcaster roster and a few public bylines. Indices are only for this list.
- `tsx script/photo-coverage.ts --inventory < people.json` checks an authorized local MediaPerson array offline. Keep results local. A filtered or paginated response covers only those rows.
- `tsx script/photo-coverage.ts --search 24` queries public Openverse metadata for one public roster entry. Check the index before running. Stop on throttling. No image is ingested.
- Optionally append an already installed local Ollama model name to the search command. Use only an approved offline model with cloud inference disabled. AI ranks metadata for review. Never use a model output as evidence of copyright or identity.

Confirm full name, publisher and professional role via independent records. Check the source caption and creator, license, commercial terms, adaptations and attribution. Check conflicting restrictions even for public-domain tags. Reject uncertain group shots, lookalikes and conflicting terms. Store only reviewed local images with exact outlet and official profile URL in editorial.json. No biometric matching or generated likenesses.

## New credits

- [Geoff Bennett](https://commons.wikimedia.org/wiki/File:Geoff_Bennett_8220665.jpg), Nbf2926, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [Quil Lawrence, NPR Baghdad Bureau Chief](https://www.flickr.com/photos/22938259@N06/4500358183), Association of Independents in Radio, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/).
- [Terry Gerton](https://www.dvidshub.net/image/342280/amc-executive-deputy-visits-asg-qatar), Jason Chudy, DVIDS, 2010, public domain. [Name and position cross-check](https://napawash.org/fellow/5465/teresa-gerton). The appearance of U.S. Department of War (DoW) visual information does not imply or constitute DoW endorsement.

Images resized or cropped under the same terms. Screenshots use test data.
