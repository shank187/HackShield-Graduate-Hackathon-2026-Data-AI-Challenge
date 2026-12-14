# VeriClaim - team Leetdata

Auto-claim triage prototype with a blind adjudicator. A claim goes from form, photo and repair estimate to a cited decision, a fraud score and a route to a person when in doubt. Fictional data, not a real insurance decision.

## Watch the demo

[![VeriClaim demo, 3.5 minutes with captions](docs/vericlaim-demo-preview.jpg)](docs/vericlaim-demo.mp4)

A 3.5-minute captioned recording of the real app, no sound needed: the policy search and file check before a claim is sent, the local damage model and Gemini on the same photo, the cited claim assistant, four decisions, photo reuse, and the test results. Fictional data.

## Results

| | Official (4, development) | Perturbed (10) | First held-out set (35), first run | Second set (30), written alongside the fix |
| --- | --- | --- | --- | --- |
| Coverage, route and fraud risk all as expected | 4/4 | 10/10 | 29/35 | 29/30 |
| Route as expected | 4/4 | 10/10 | 30/35 | 30/30 |
| Paid automatically when a person should have looked | 0 | 0 | **3** | **0** |
| Fraud review: precision / recall | 1.00 / 1.00 | 1.00 / 1.00 | 1.00 / 0.63 | 1.00 / 1.00 |
| Decisions without a valid citation | 0 | 0 | 0 | 0 |
| Sent to a person | 2/4 | 10/10 | 16/35 | 19/30 |

Mean time per claim is under 0.1 s on one laptop, with no paid API.

**The figure that matters: claims paid automatically that a person should have seen.** 3 on the first held-out run; 0 now on that set, and 0 on the second.

**How to read this.** All files are synthetic and the same team wrote the rules and the labels, so none of it is accuracy on real claims. Each of the two extra sets was written from the policy clauses before the code it tests, run once, and its first run is kept with a fingerprint of the case files: [first set](results/holdout-first-run.json), [second set](results/second-set-first-run.json).

- **First set:** run on the rules as submitted on 10 December. All three wrong payments were one gap: the description, the estimate and the drawing could name different parts of the car and nothing compared them.
- **Then:** we added that comparison and more wordings of the estimate total. On the first set this leaves 0 wrong payments, but that is no longer an unseen figure.
- **Second set:** written before that code, by authors who knew what was about to be fixed, so read it as a check of the fix rather than of the unexpected. The two sets label a damaged-part mismatch differently: the first follows the wording of clause C-04 and expects a fraud review, the second expects a person, which is what the rules now do on purpose, because reading parts from keywords is too weak to raise a fraud flag. Their fraud figures are therefore not comparable. Its one miss is a risk label for two disagreeing estimates; the claim does go to a person.

[results/metrics.json](results/metrics.json) holds the current run of everything. The reviewer desk shows the same figures under Test results.

Also: [example decision](results/example-decision.json), [report (PDF)](docs/VeriClaim-Report.pdf).

## Limits

- The photo reader marks red areas on the synthetic drawings. It is not a damage detector: a PNG or JPEG never leads to an automatic payment.
- The estimate reader needs labelled lines for the total, date and zone (text or PDF with a text layer; no scans).
- The damaged part is compared between the description, the estimate and the words written on a drawing, by keywords in French and English. Real photos carry no such words, so their content is not compared. Neighbouring parts are listed apart (boot and rear bumper, bonnet and front bumper), so some honest claims go to a person.
- By default damage is not located on real photos. YOLO-World (an organizer-listed model) was tried on 4 openly licensed photos and did not locate damage, so it is not used.
- Optional damage model for real photos, as a suggestion to the reviewer that changes no decision: set `VISION_URL=http://vision:9000` in `.env`, then `docker compose --profile vision up -d --build`. It is [AUTOPS YOLO11s-seg](https://huggingface.co/abdullahg7/AUTOPS-yolo_models) (AGPL-3.0, see `src/vision/NOTICE`), trained on CarDD (not cleared for commercial use). Its author reports 62.7 box AP on CarDD. On 2,047 test photos of a third-party copy of VehiDE (the uploader's split; its missing-part labels removed, torn panels counted as cracks, and holes in panels mislabelled as flat tyres; leaving those out does not change the picture) it found 6% of the labelled damage boxes with 17% precision at confidence 0.40 and overlap 0.5, and drew at least one box on 64% of damaged photos: far too weak to decide anything. By eye on about 20 web photos of cars it marked several clear lamp, glass and scratch damages, missed some heavy crash and smashed-window damage, called a cracked windscreen a dent, and once reported shattered glass on a windscreen that looked intact. It does not know missing or torn-off parts. The 0.40 threshold was chosen by eye. We also fine-tuned it for 30 minutes on 9,545 VehiDE photos (6 classes) on a laptop GPU: on the same 2,047 test photos, precision rose from 17% to 78% and recall from 6% to 8%, with a box on 25% of damaged photos instead of 64%; it is more careful and still misses most damage. A further hour of training raised recall to 12% and lowered precision to 69%, with a box on 41% of damaged photos. Neither fine-tune is the model the app loads.
- A photo already sent with another claim sends the claim to fraud review (a 256-bit difference fingerprint). Measured on 2,042 car photos from a VehiDE copy, borders cropped: 2,035 copies saved at half size and JPEG quality 40 were recognised, and no two different photos matched (the closest differ by 50 bits of 256; the limit is 20). Cropping, mirroring or a second photo of the same damage are not recognised. Photos of withdrawn claims, and photos added after a claim was sent, are not compared.
- The decision uses fixed rules; no language model is involved. Confidence values are fixed, not calibrated.

## Run the claims

```bash
cd src/backend
uv run python cli.py --all                 # the 4 official cases; records go to runs/
uv run python -m evaluation.harness        # rewrites results/metrics.json
```

## Install and run

Needs `uv` 0.13, Node 20.9+, and Docker for the web app. No API key.

```bash
make setup                 # install locked dependencies
make check                 # lint, type check, tests
cp .env.example .env       # set POSTGRES_PASSWORD (letters and digits) and
                           # REVIEWER_PASSWORD (12 characters or more)
make up                    # http://127.0.0.1:3000, API on :8000/health
```

Claimants use "Send a claim" and "Follow a claim"; reviewers sign in with `REVIEWER_PASSWORD`. The review screens show the deciding rule, dates, amounts and pictures for each claim, and answer questions by quoting the claim's saved records with their sources. By default this is retrieval with no language model. Optionally a model answers from all of the claim's records: set `LLM_MODEL` with `LLM_BASE_URL` (a local Ollama server) or with `LLM_API_KEY` (Google's Gemini API, tried with `gemini-3.5-flash-lite`). With Gemini the claim's records and the question are sent to Google, whose free tier may use and review them, so use fictional data only. An answer that cites an unknown record or states a number the records do not hold is discarded; the check does not prove the rest is right, and answers are not evaluated. No model touches a decision, score or amount.

With Gemini set up, a reviewer can also ask it about one photo; it is asked automatically only when our damage model marked nothing and a reviewer opens the claim. It receives a downscaled copy without camera data, plus the claimant's description. Its boxes are drawn in a second colour, its percentages are its own statement and are not calibrated, and each answer is logged with the model, time and trigger (`opinions.json` in the run). The assistant can answer with Gemini or from the records only. Model calls are limited to 20 a minute; when the provider is slow, refuses or is over its limit, the reviewer is told why and still gets the quoted records. The claim form checks files before sending for what is missing or unreadable; it deliberately says nothing about dates or amounts that disagree.

Uploaded photos must be JPG or PNG (drawings are refused), pictures above 50 megapixels are not decoded, and estimate lines over 300 characters are ignored. Duplicate detection covers reused photos only; an automatic payment is limited to 5,000 EUR (a chosen value), and there is no per-client rate limit yet.

The web app ships the Source Sans 3 and Source Serif 4 fonts (SIL Open Font License, [licences](src/frontend/app/fonts)), so pages load nothing from outside.

Without `make`:

```bash
cd src/backend && uv sync --frozen && uv run pytest -q
```

Team documents: [system design](docs/SYSTEM_DESIGN.md), [workflow diagram](docs/architecture.svg), [contract](docs/CONTRACT.md), [repository](docs/REPO.md), [judging checklist](docs/JUDGING.md), [what is next](docs/ROADMAP.md).

---

The organizers' starter text follows.

# VeriClaim Hackathon

VeriClaim est un prototype de tri et d'arbitrage de sinistres d'assurance. Le systeme recoit un dossier de sinistre automobile et produit une decision traceable, un score de risque de fraude et un projet de lettre.

Ce depot est le kit de depart des equipes. Il contient le sujet, le perimetre recommande, les contrats d'echange, un dossier de demonstration et la grille d'evaluation.

## Demarrage rapide

1. Lire [BRIEF.md](BRIEF.md), puis choisir un niveau d'ambition.
2. Prendre connaissance du contrat [contracts/evidence-store.schema.json](contracts/evidence-store.schema.json).
3. Executer la chaine sur [data/sample-claim](data/sample-claim/).
4. Mesurer le resultat avec [EVALUATION.md](EVALUATION.md).
5. Pour noter les equipes, suivre [EVALUATOR_GUIDE.md](EVALUATOR_GUIDE.md).
6. Completer [SUBMISSION.md](SUBMISSION.md) avant la soutenance.
7. Pour le workflow des branches et les acces directs, suivre [COLLABORATION.md](COLLABORATION.md).
8. Pour les resultats et metriques a fournir, suivre [RESULTS_EXPECTATIONS.md](RESULTS_EXPECTATIONS.md).

## Travail demande aux equipes

Construire un prototype qui transforme un dossier de sinistre automobile en decision exploitable et verifiable.

Le prototype doit au minimum :

- recevoir et valider un dossier de sinistre ;
- analyser au moins deux modalites, par exemple formulaire + image ou formulaire + document ;
- produire des conclusions structurees dans l'EvidenceStore ;
- rechercher les clauses pertinentes du contrat et citer les preuves utilisees ;
- calculer un score de risque de fraude avec des signaux explicables ;
- prendre une decision ou orienter le dossier vers une revue humaine ;
- gerer au moins un fichier manquant, une information contradictoire ou une sortie invalide ;
- fournir une demonstration, des tests et des mesures ;
- documenter les choix techniques, les limites, la latence et le cout estime.

Les equipes peuvent choisir le niveau de base, intermediaire ou avance decrit dans [BRIEF.md](BRIEF.md). Elles doivent privilegier une chaine complete et mesuree plutot qu'une couverture superficielle de toutes les modalites.

## Dataset principal recommande

Le projet recommande **VehiDE** pour l'analyse des dommages automobiles. Il contient environ 13 945 photos haute resolution et plus de 32 000 instances annotees. La page du dataset indique une licence Apache 2.0. Les instructions de telechargement reproductibles sont dans [data/vehide/README.md](data/vehide/README.md).

Les images ne sont pas incluses dans GitHub en raison de leur taille ; chaque equipe les telecharge localement.

Le pack de cas synthetiques inclut aussi des declarations, polices, clauses de contrat et resultats attendus pour tester le flux complet : [data/synthetic-dataset/README.md](data/synthetic-dataset/README.md).



## Principes non negociables

- Les donnees de demonstration sont synthetiques : ne jamais deposer de donnees personnelles reelles.
- L'arbitre ne lit que l'EvidenceStore, jamais les pieces brutes.
- Toute affirmation de decision doit citer un `evidence_id` existant.
- Une sortie invalide doit etre rejetee explicitement et rester observable.
- Les secrets restent dans un fichier `.env` local et ne sont jamais commites.

## Structure

```text
BRIEF.md                 Sujet et objectifs
ARCHITECTURE.md          Architecture cible et flux de demo
DATASETS.md              Donnees autorisees et regles de confidentialite
EVALUATION.md            Mesures et grille de notation
SUBMISSION.md            Checklist de rendu des equipes
EVALUATOR_GUIDE.md       Procedure de notation commune
contracts/               Contrats JSON de l'interface entre agents
data/sample-claim/       Dossier synthetique de demonstration
data/synthetic-dataset/  Cas, polices et contrat synthetiques
data/vehide/             Instructions pour le dataset image principal
```

## Services optionnels

Une implementation locale est acceptable. Les services suivants sont facultatifs : un fournisseur LLM, Supabase pour la persistance et Langfuse pour la tracabilite. Les equipes doivent documenter leurs choix et les limites de leur prototype.

## Licence des donnees

Chaque equipe doit verifier la licence des jeux de donnees externes utilises et l'indiquer dans sa presentation. Le dossier `data/sample-claim` est synthetique et fourni uniquement pour la demonstration.