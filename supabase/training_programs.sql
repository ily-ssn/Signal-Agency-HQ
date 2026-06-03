-- Signal Agency — Training Programs Seed
-- Run in Supabase SQL Editor

-- ── Programs ──────────────────────────────────────────────────
insert into training_programs (title, description, thumbnail_color, niche, tier, is_mandatory, order_index)
select v.title, v.description, v.thumbnail_color, v.niche::text, v.tier, v.is_mandatory, v.order_index
from (values
  ('Brand Partnerships 101',
   'Learn how to find brands, write cold outreach that gets replies, and build a pitch deck that converts. The foundation every creator needs.',
   '#6366f1', null, 'rising', true, 1),
  ('Rate Negotiation',
   'Know your worth and prove it. Covers pricing frameworks, counter-offer tactics, and how to negotiate contracts without losing the deal.',
   '#f59e0b', null, 'rising', false, 2),
  ('Content That Converts',
   'Hook formulas, storytelling structures, and CTA strategies that turn views into clicks. Platform-specific tactics for IG, TikTok, and YouTube.',
   '#10b981', null, 'rising', false, 3),
  ('Growing Your Audience',
   'Algorithm playbooks for every major platform. Consistency systems, collaboration strategies, and how to convert followers into a loyal community.',
   '#38bdf8', null, 'emerging', false, 4),
  ('Media Kit Mastery',
   'Build a media kit that lands brand deals. What to include, how to design it, when to update it, and how to position your stats compellingly.',
   '#a78bfa', null, 'emerging', false, 5),
  ('Legal & Contracts',
   'Red flags to spot in brand contracts, IP ownership basics, exclusivity clauses, and what to always negotiate before you sign anything.',
   '#f43f5e', null, 'emerging', false, 6),
  ('Analytics & Reporting',
   'Turn your numbers into a story brands want to pay for. How to read your data, build end-of-campaign reports, and use results to get rehired.',
   '#fb923c', null, 'established', false, 7),
  ('UGC for Brands',
   'The full UGC creator playbook: deliverable formats, usage rights pricing, how to structure packages, and landing retainer deals with brands.',
   '#34d399', null, 'established', false, 8)
) as v(title, description, thumbnail_color, niche, tier, is_mandatory, order_index)
where not exists (
  select 1 from training_programs p where p.title = v.title
);


-- ── Modules ────────────────────────────────────────────────────
insert into training_modules (program_id, title, description, order_index, xp_reward)
select p.id, m.title, m.description, m.order_index, m.xp_reward
from training_programs p
join (values
  ('Brand Partnerships 101', 'Finding the Right Brands',       'How to identify brands that match your niche, values, and audience — and where to find their contact details.',    1, 50),
  ('Brand Partnerships 101', 'Cold Outreach That Gets Replies','Subject lines, email templates, and DM scripts that get brand managers to actually respond.',                     2, 75),
  ('Brand Partnerships 101', 'Building Your Pitch Deck',       'Slide-by-slide walkthrough of a pitch deck that has landed six-figure creator deals.',                            3, 100),
  ('Rate Negotiation', 'How to Price Your Content',            'CPM-based pricing, flat fee vs revenue share, and how to set your floor rate without underselling.',              1, 60),
  ('Rate Negotiation', 'The Counter-Offer Playbook',           'Scripts and tactics for negotiating higher rates without killing the deal or damaging the relationship.',         2, 80),
  ('Rate Negotiation', 'Contract Red Flags',                   'The clauses that cost creators money — exclusivity traps, usage right grabs, and kill-fee gaps.',                3, 90),
  ('Content That Converts', 'The Hook Formula',                '8 proven hook types with real examples from top creators. How to stop the scroll in the first 2 seconds.',        1, 50),
  ('Content That Converts', 'Storytelling for Creators',       'Story arcs that keep viewers watching to the end — and make sponsored content feel native.',                     2, 70),
  ('Content That Converts', 'CTAs That Actually Convert',      'Placement, wording, and timing of CTAs across different content formats and platforms.',                         3, 60),
  ('Growing Your Audience', 'Instagram & TikTok Algorithms',   'How each algorithm ranks and distributes content — and how to post smarter, not just more.',                     1, 70),
  ('Growing Your Audience', 'Consistency Systems',             'Content calendars, batch filming, and weekly routines that prevent burnout while staying consistent.',            2, 60),
  ('Growing Your Audience', 'Collabs & Cross-Promotion',       'How to find the right collaboration partners and structure collabs that grow both audiences.',                   3, 80),
  ('Media Kit Mastery', 'What Goes in Your Media Kit',         'The 10 essential sections every brand looks for — and the 3 that most creators leave out.',                      1, 50),
  ('Media Kit Mastery', 'Positioning Your Stats',              'How to frame your numbers even when they''re small — engagement rate, niche authority, and audience quality.',   2, 70),
  ('Media Kit Mastery', 'Design & Presentation',               'Tools, templates, and design principles to make your kit look agency-level without hiring a designer.',          3, 60),
  ('Legal & Contracts', 'Understanding Brand Contracts',       'Plain-English breakdown of the clauses brands include and what they actually mean for you.',                     1, 80),
  ('Legal & Contracts', 'IP, Exclusivity & Usage Rights',      'Who owns the content you create — and how to price and protect your intellectual property.',                    2, 90),
  ('Legal & Contracts', 'What to Always Negotiate',            'The 5 things you should always push back on before signing, and scripts to do it professionally.',               3, 100),
  ('Analytics & Reporting', 'Reading Your Platform Analytics', 'Which metrics matter, which are vanity, and how to find the numbers brands actually care about.',                1, 60),
  ('Analytics & Reporting', 'Building Campaign Reports',       'A template for end-of-campaign reports that impress brands and increase repeat bookings.',                       2, 80),
  ('Analytics & Reporting', 'Using Data to Upsell',            'How to use strong results to renegotiate rates, expand scope, and turn one-off deals into retainers.',           3, 90),
  ('UGC for Brands', 'UGC vs Influencer Content',              'The difference, why brands want both, and how to position yourself for UGC deals alongside influencer work.',    1, 50),
  ('UGC for Brands', 'Pricing & Packages',                     'How to structure UGC packages, charge for usage rights, and build recurring revenue with brand retainers.',      2, 80),
  ('UGC for Brands', 'Delivering Professional UGC',            'Briefs, revisions, file formats, and client communication that gets you 5-star feedback and rehires.',           3, 70)
) as m(prog_title, title, description, order_index, xp_reward)
  on p.title = m.prog_title
where not exists (
  select 1 from training_modules tm
  where tm.program_id = p.id and tm.title = m.title
);
