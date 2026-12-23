<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="logo/cypabos-nen-toi.svg">
  <img src="logo/cypabos-nen-sang.svg" alt="Cypabos logo" width="112">
</picture>

# Cypabos

**A working-capital advisory assistant for bank relationship managers (RMs)**<br>
It spots which SME is about to run short of cash, compares a payment extension with the available loans, and drafts advice that the RM approves before the customer sees it.

Team Fprinciples · Hack4Biz 2026, Topic 1: AI Working Capital Financing Agent<br>
[Tiếng Việt](README.md) (full version) · **English summary**

</div>

> [!IMPORTANT]
> Cypabos supports the RM. This prototype does not approve loans, disburse money or send messages by itself. The customer note always says it is a suggestion, not a loan approval, and it opens only after the RM approves the plan.

## The problem

A small distributor buys on supplier credit and sells on credit to its own customers. The order is profitable, but cash goes out before it comes in.

<img src="docs/anh/thuc-trang-en.png" alt="Six public figures on trade credit, late payment and access to finance in Viet Nam">

Sources: [Atradius Payment Practices Barometer, Vietnam 2025](https://atradius.be/dam/jcr:c118f442-fed0-4104-a74a-bce847d3c2e4/payment-practices-barometer-asia-2025-vietnam-en.pdf) (n = 300), [World Bank Enterprise Surveys, Viet Nam 2023](https://www.enterprisesurveys.org/content/dam/enterprisesurveys/documents/country/Viet-Nam-2023.pdf) (n = 1,028), [VCCI 2025 report, via VTV](https://english.vtv.vn/news/banks-shift-to-cash-flow-lending-to-unlock-capital-for-smes-20260522075956271.htm).

## The solution

Seven steps take a case from data to a one-page note for the customer. Every step says who does the work: code, AI or the RM.

<img src="docs/anh/pipeline-en.png" alt="Seven-step pipeline with a worked example, SME0144">

- **Code computes.** Every figure comes from a pure Python core and carries an id in the calculation ledger.
- **AI only reads.** It turns a supplier's free-text reply into seven JSON fields with quotes. Code finds each quote in the message again and rejects numbers that do not match.
- **The RM decides.** Three gates cannot be skipped: customer consent, confirming the supplier's promise, approving the plan.

| Sample case | Situation | What Cypabos advises |
|---|---|---|
| SME0009 | Cash gap, several workable loans | Borrow the option with the best net gain, and show the closest VPBank product |
| SME1091 | Confirmed supermarket invoices, VPBank products only | Invoice factoring |
| SME0007 | Losing money on operations | **Do not borrow**; fix pricing and running costs first |
| SME0144 | The only loan arrives one day late | Ask for a one-day extension, then borrow |

## How to use it

| Step | You do | You see |
|---|---|---|
| **1. Enter** | Open the web app and click **Dùng thử** (try it, no account) | **Hôm nay** (Today): customers about to run short, most urgent first |
| **2. Pick a customer** | Click a customer, tick both consent boxes, click **Mở kế hoạch** (Open plan) | How much is missing, from which date, how many days are left |
| **3. Read the plan** | Compare the options, click any amount to see its formula, drag the due date to test an extension | Which options arrive in time, their cost and net gain, and the latest filing date |
| **4. Ask for an extension**, if needed | Click **Chép tin** (Copy message) and send it yourself, then paste the reply and click **Đọc tin** (Read) | Accept, counter-offer or ask again, with the reason |
| **5. Approve** | Click **Duyệt kế hoạch** (Approve), then **In hoặc lưu PDF** (Print or save) | A one-page note for the customer |

<img src="docs/anh/hd-3-ke-hoach.jpg" alt="Plan screen with six numbered areas">

<sub>1 cash gap · 2 forecast balance · 3 stress test · 4 papers, risk flags, existing debt · 5 options · 6 recommendation and latest filing date. The interface is in Vietnamese because its users are Vietnamese RMs. Full illustrated guide (Vietnamese): [docs/huong_dan_su_dung.md](docs/huong_dan_su_dung.md).</sub>

## Architecture

<img src="docs/anh/kien-truc-en.png" alt="Architecture: users, interface, API, calculation core, AI message reader, data and external systems">

The core has no network access and never calls AI, so the same input always gives the same result. The AI reader is replaceable through one environment variable: keyword rules, `qwen2.5:7b` running locally through Ollama, or Claude through the Messages API. If AI is down, the RM types the promise in by hand and everything else keeps working.

## Research behind the design

<img src="docs/anh/nghien-cuu-en.png" alt="Eight studies and how Cypabos applies them">

The [Vietnamese README](README.md#nghien-cuu) links all twelve studies and names the module where each one is applied.

## How well does the AI read?

<img src="docs/anh/do-ai-en.png" alt="Accuracy and critical errors of the AI reader against a keyword baseline, with 95% confidence intervals">

Measured once on a locked set of 120 test messages on 22 Dec 2026. Only 10 of them were written by people. The intervals overlap, so the RM still confirms every promise. Details: [eval/RESULTS.md](eval/RESULTS.md).

## How it differs

<img src="docs/anh/so-sanh-en.png" alt="Cypabos compared with cash-flow software, loan marketplaces and bank AI copilots">

## Business model and financials

<img src="docs/anh/canvas-en.png" alt="Business Model Canvas">

<img src="docs/anh/tai-chinh-en.png" alt="Upfront capital, revenue and running cost by year, cumulative cash flow in three scenarios">

Base case with 200 RMs, three years and a 12% discount rate: CapEx VND 2,669m, NPV VND 1,347m, ROI 25%, payback in 2.2 years. The low case loses money (ROI −94%), which is why the plan starts with a small pilot. The subscription price is an illustration; it has not been tested with customers.

## Roadmap

<img src="docs/anh/lo-trinh-en.png" alt="Four stages from MVP to scale, with a gate between stages">

## Run it

You need Python 3.11+, Node.js 24, pnpm 10 and the dataset supplied by the organizers, which is not included in this repository.

```bash
export H4B_DATASET=/path/to/dataset
export XOAYKIP_READER=luat          # keyword rules; use "local" for qwen2.5:7b through Ollama
python3 -m venv .venv && . .venv/bin/activate
python -m pip install -r requirements.txt
corepack pnpm@10 --dir web install --frozen-lockfile
corepack pnpm@10 --dir web build
python -X utf8 -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000 and choose **Dùng thử** (try it without an account). Windows commands are in the [Vietnamese README](README.md#chay).

## Testing

```bash
python -X utf8 -m unittest discover -s tests -v
```

| Suite | Result |
|---|---|
| All automated tests, 17 files | **222/222 passed** |
| Lowest balance, lowest week and first negative week against the organizers' practice set | **50/50** cases match |
| Eligibility decisions and the exact reason text | **684/684** rows match |
| Plans for all 1,350 synthetic cases, every figure traceable | Passed |

## Limits

- All cases use synthetic data from the organizers. Nothing here describes a real customer.
- Core banking, the CIC credit bureau, e-invoices and bank sign-on are mocked.
- The forecast does not include principal repayments on existing loans.
- Financial figures rest on assumptions that a three-month pilot has to check.

## Credits for the demo video

- Voice-over: AI voice by [ElevenLabs](https://elevenlabs.io)
- Background music "Deep Urban" and sound effects: [Mixkit](https://mixkit.co)
- Editing: [Remotion](https://www.remotion.dev). 3D art: [Blender](https://www.blender.org) and Sculta

The video shows the real product at commit `6e3662b`. The commit after it only adds these credits to the README; the source code is unchanged.
