-- Signal Agency — Training Programs Seed
-- Run in Supabase SQL Editor

-- Programs
insert into training_programs (id, title, description, thumbnail_color, niche, tier, is_mandatory, order_index) values
  ('prog-01', 'Brand Partnerships 101',  'Learn how to find brands, write cold outreach that gets replies, and build a pitch deck that converts. The foundation every creator needs.', '#6366f1', null, 'rising',    true,  1),
  ('prog-02', 'Rate Negotiation',         'Know your worth and prove it. Covers pricing frameworks, counter-offer tactics, and how to negotiate contracts without losing the deal.',          '#f59e0b', null, 'rising',    false, 2),
  ('prog-03', 'Content That Converts',    'Hook formulas, storytelling structures, and CTA strategies that turn views into clicks. Platform-specific tactics for IG, TikTok, and YouTube.', '#10b981', null, 'rising',    false, 3),
  ('prog-04', 'Growing Your Audience',    'Algorithm playbooks for every major platform. Consistency systems, collaboration strategies, and how to convert followers into a loyal community.',  '#38bdf8', null, 'emerging',  false, 4),
  ('prog-05', 'Media Kit Mastery',        'Build a media kit that lands brand deals. What to include, how to design it, when to update it, and how to position your stats compellingly.',    '#a78bfa', null, 'emerging',  false, 5),
  ('prog-06', 'Legal & Contracts',        'Red flags to spot in brand contracts, IP ownership basics, exclusivity clauses, and what to always negotiate before you sign anything.',            '#f43f5e', null, 'emerging',  false, 6),
  ('prog-07', 'Analytics & Reporting',    'Turn your numbers into a story brands want to pay for. How to read your data, build end-of-campaign reports, and use results to get rehired.',    '#fb923c', null, 'established',false, 7),
  ('prog-08', 'UGC for Brands',           'The full UGC creator playbook: deliverable formats, usage rights pricing, how to structure packages, and landing retainer deals with brands.',     '#34d399', null, 'established',false, 8)
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  thumbnail_color = excluded.thumbnail_color,
  order_index = excluded.order_index;

-- Modules for Brand Partnerships 101
insert into training_modules (id, program_id, title, description, order_index, xp_reward) values
  ('mod-01-01', 'prog-01', 'Finding the Right Brands',      'How to identify brands that match your niche, values, and audience — and where to find their contact details.',    1, 50),
  ('mod-01-02', 'prog-01', 'Cold Outreach That Gets Replies','Subject lines, email templates, and DM scripts that get brand managers to actually respond.',                     2, 75),
  ('mod-01-03', 'prog-01', 'Building Your Pitch Deck',      'Slide-by-slide walkthrough of a pitch deck that has landed six-figure creator deals.',                            3, 100)
on conflict (id) do nothing;

-- Modules for Rate Negotiation
insert into training_modules (id, program_id, title, description, order_index, xp_reward) values
  ('mod-02-01', 'prog-02', 'How to Price Your Content',     'CPM-based pricing, flat fee vs revenue share, and how to set your floor rate without underselling.',              1, 60),
  ('mod-02-02', 'prog-02', 'The Counter-Offer Playbook',    'Scripts and tactics for negotiating higher rates without killing the deal or damaging the relationship.',         2, 80),
  ('mod-02-03', 'prog-02', 'Contract Red Flags',            'The clauses that cost creators money — exclusivity traps, usage right grabs, and kill-fee gaps.',                3, 90)
on conflict (id) do nothing;

-- Modules for Content That Converts
insert into training_modules (id, program_id, title, description, order_index, xp_reward) values
  ('mod-03-01', 'prog-03', 'The Hook Formula',              '8 proven hook types with real examples from top creators. How to stop the scroll in the first 2 seconds.',        1, 50),
  ('mod-03-02', 'prog-03', 'Storytelling for Creators',     'Story arcs that keep viewers watching to the end — and make sponsored content feel native.',                     2, 70),
  ('mod-03-03', 'prog-03', 'CTAs That Actually Convert',    'Placement, wording, and timing of CTAs across different content formats and platforms.',                         3, 60)
on conflict (id) do nothing;

-- Modules for Growing Your Audience
insert into training_modules (id, program_id, title, description, order_index, xp_reward) values
  ('mod-04-01', 'prog-04', 'Instagram & TikTok Algorithms', 'How each algorithm ranks and distributes content — and how to post smarter, not just more.',                     1, 70),
  ('mod-04-02', 'prog-04', 'Consistency Systems',           'Content calendars, batch filming, and weekly routines that prevent burnout while staying consistent.',            2, 60),
  ('mod-04-03', 'prog-04', 'Collabs & Cross-Promotion',     'How to find the right collaboration partners and structure collabs that grow both audiences.',                   3, 80)
on conflict (id) do nothing;

-- Modules for Media Kit Mastery
insert into training_modules (id, program_id, title, description, order_index, xp_reward) values
  ('mod-05-01', 'prog-05', 'What Goes in Your Media Kit',   'The 10 essential sections every brand looks for — and the 3 that most creators leave out.',                     1, 50),
  ('mod-05-02', 'prog-05', 'Positioning Your Stats',        'How to frame your numbers even when they''re small — engagement rate, niche authority, and audience quality.',   2, 70),
  ('mod-05-03', 'prog-05', 'Design & Presentation',         'Tools, templates, and design principles to make your kit look agency-level without hiring a designer.',          3, 60)
on conflict (id) do nothing;

-- Modules for Legal & Contracts
insert into training_modules (id, program_id, title, description, order_index, xp_reward) values
  ('mod-06-01', 'prog-06', 'Understanding Brand Contracts',  'Plain-English breakdown of the clauses brands include and what they actually mean for you.',                     1, 80),
  ('mod-06-02', 'prog-06', 'IP, Exclusivity & Usage Rights', 'Who owns the content you create — and how to price and protect your intellectual property.',                    2, 90),
  ('mod-06-03', 'prog-06', 'What to Always Negotiate',       'The 5 things you should always push back on before signing, and scripts to do it professionally.',              3, 100)
on conflict (id) do nothing;

-- Modules for Analytics & Reporting
insert into training_modules (id, program_id, title, description, order_index, xp_reward) values
  ('mod-07-01', 'prog-07', 'Reading Your Platform Analytics','Which metrics matter, which are vanity, and how to find the numbers brands actually care about.',               1, 60),
  ('mod-07-02', 'prog-07', 'Building Campaign Reports',      'A template and walkthrough for end-of-campaign reports that impress brands and increase repeat bookings.',       2, 80),
  ('mod-07-03', 'prog-07', 'Using Data to Upsell',           'How to use strong results to renegotiate rates, expand scope, and turn one-off deals into retainers.',          3, 90)
on conflict (id) do nothing;

-- Modules for UGC for Brands
insert into training_modules (id, program_id, title, description, order_index, xp_reward) values
  ('mod-08-01', 'prog-08', 'UGC vs Influencer Content',      'The difference, why brands want both, and how to position yourself for UGC deals alongside influencer work.',    1, 50),
  ('mod-08-02', 'prog-08', 'Pricing & Packages',             'How to structure UGC packages, charge for usage rights, and build recurring revenue with brand retainers.',     2, 80),
  ('mod-08-03', 'prog-08', 'Delivering Professional UGC',    'Briefs, revisions, file formats, and client communication that gets you 5-star feedback and rehires.',          3, 70)
on conflict (id) do nothing;

-- Sample lessons for Brand Partnerships 101 (Module 1)
insert into training_lessons (id, module_id, title, content_type, content_url, duration_seconds, order_index) values
  ('les-01-01-01', 'mod-01-01', 'Where to Find Brand Contacts',   'video', null, 480,  1),
  ('les-01-01-02', 'mod-01-01', 'Building Your Brand Target List', 'article', null, 300, 2),
  ('les-01-02-01', 'mod-01-02', 'The Perfect Cold Email',          'video', null, 540,  1),
  ('les-01-02-02', 'mod-01-02', 'DM Scripts That Work',            'article', null, 240, 2),
  ('les-01-03-01', 'mod-01-03', 'Pitch Deck Structure',            'video', null, 720,  1),
  ('les-01-03-02', 'mod-01-03', 'Real Pitch Deck Examples',        'article', null, 360, 2)
on conflict (id) do nothing;
