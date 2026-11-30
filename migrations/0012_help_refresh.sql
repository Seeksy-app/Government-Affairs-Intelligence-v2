-- Help Center refresh (Nov 2026): the welcome tour mentions Cards and the
-- account menu; sharing an answer covers switching a link off; privacy
-- points to the Security page; new articles for topic cards and Security.
-- Starter articles are only inserted once, so existing databases need this.
-- Generated from server/services/help-docs.ts. Safe to run more than once.

UPDATE kb_articles
SET title = $help$Welcome: how GovernmentAffairs.io is organized$help$,
    summary = $help$The top bar, the left rail, and the Today page in two minutes.$help$,
    content = $help$GovernmentAffairs.io helps you answer two questions fast: **should my client be worried about this?** and **who do I need to reach?**

## The top bar
- **News**, **Press** and **Should I be worried?** show a small number when something new arrived today: important stories for your firm, releases from your agencies, and answers written today.
- **Markets** shows prediction-market odds on elections and policy outcomes.
- **Cards** holds the one-screen topic cards you've made for clients.
- **Research assistant** opens a chat panel for quick questions, including searching the congressional staff directory.
- **Search** (or press ⌘K) finds bills, staff and contacts.
- Your picture or initials in the top-right corner opens **Settings**, **Sources**, **Security** and **Log out**.

## The left rail
**Today** is home. **People** holds contacts, your clients, the staff directory, members of Congress and client portals. **Strategy** and **Research** are for planning outreach and collecting material. **Bills** and **Hearings** follow legislation. **Help** is this page.

## Today
Your morning brief: the news and agency releases that matter to your firm, ranked, with your latest "Should I be worried?" answers, your shortcuts, D.C. weather and the at-a-glance counts.$help$,
    updated_at = now()
WHERE scope = 'client' AND slug = 'welcome';

UPDATE kb_articles
SET title = $help$Sharing an answer with a client$help$,
    summary = $help$Internal versus shareable, the share link, and switching a link off.$help$,
    content = $help$Every answer starts **Internal**: frank and written for your team. For a polished version suitable for a client, open **Edit**, choose **Shareable**, save, and **Regenerate**. Then open **Share link → Copy link** for a link you can send.

Read it before you send it. You know the client; the answer is a strong first draft backed by its sources.

## Switching a link off
Sent it to the wrong person, or the situation changed? Open **Share link → Switch off link**. The link stops working at once, and anyone who opens it sees that it was switched off. **Turn on a new link** gives you a fresh one; the old link never works again.

Want something shorter for a client's phone? Use **Make a card** on the answer.$help$,
    updated_at = now()
WHERE scope = 'client' AND slug = 'sharing-an-answer';

UPDATE kb_articles
SET title = $help$Privacy and your data$help$,
    summary = $help$Who sees your answers, clients and questions.$help$,
    content = $help$- Your profile, clients, never-say lists and questions belong to your firm's account. They aren't shown to other firms or to your clients.
- Client portals start **switched off** and only show what you choose to share.
- Shared answer and card links can be switched off at any time, and they stop working at once.
- Answers and briefs are drafted with SI (super intelligence) from cited public sources. Always review before sharing.
- The staff directory, bills, press releases and news come from public and licensed sources shared by everyone on the platform.

For the full picture (who's on your team, what can be reached from outside your firm, and which services handle your information) open **Security** from the menu under your picture.$help$,
    updated_at = now()
WHERE scope = 'client' AND slug = 'privacy-and-your-data';

INSERT INTO kb_articles (scope, category_id, title, slug, summary, content, is_published)
SELECT 'client', c.id, $help$Topic cards for your clients$help$, 'topic-cards', $help$Turn an answer into one phone-sized card, share it, and see replies.$help$, $help$A topic card is an answer boiled down to one screen your client can read on a phone before a meeting.

## Making one
On any answer, choose **Make a card**. You get the concern level, what to know, three talking points, the pros and cons, and the sources, following the client's never-say list. Edit anything; the preview beside the editor shows exactly what your client will see.

## Sharing
**Share** gives you a private link. Your client can open it on any phone, swipe through it in **Meeting mode**, add it to their home screen, and read it again even offline.

## Replies
Your client can tap **Got it** or **I have a question**. Replies are emailed to you and show on Today under **Client replies**.

**Stop sharing** turns the link off at once. Sharing again makes a new link.$help$, true
FROM kb_categories c
WHERE c.scope = 'client' AND c.name = $help$Should I be worried?$help$
  AND NOT EXISTS (SELECT 1 FROM kb_articles a WHERE a.scope = 'client' AND a.slug = 'topic-cards')
LIMIT 1;

INSERT INTO kb_articles (scope, category_id, title, slug, summary, content, is_published)
SELECT 'client', c.id, $help$Security: who can get in and what's shared$help$, 'security', $help$Your team, everything reachable from outside your firm, and where your data goes.$help$, $help$Open **Security** from the menu under your picture in the top-right corner.

- **Your firm:** how many people and admins are on your team, invites still open, everything that can be opened from outside your firm (live portals, shared cards and answer links), and when your own sign-in ends.
- **How it's protected:** encryption, how passwords are kept, the pause after too many wrong passwords, and what's on our list next.
- **Where your data goes:** each service that handles your firm's information, and exactly what it sees.

Forgot your password? Use **Forgot password** on the sign-in page. Setting a new password signs you out on your other devices.

The same information for people outside the app is at **app.governmentaffairs.io/security-privacy**.$help$, true
FROM kb_categories c
WHERE c.scope = 'client' AND c.name = $help$Account & settings$help$
  AND NOT EXISTS (SELECT 1 FROM kb_articles a WHERE a.scope = 'client' AND a.slug = 'security')
LIMIT 1;
