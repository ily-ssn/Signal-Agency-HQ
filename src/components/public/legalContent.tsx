import type { ReactNode } from 'react';
import { openConsentSettings } from '../../lib/consent';

/**
 * Signal — legal document content.
 *
 * Written from an audit of this repository, not from a template. Every
 * factual claim below is traceable to code:
 *
 *   - Google Sign-In scopes: src/components/Login.tsx passes no `scopes`
 *     option to signInWithOAuth, so Supabase's Google default applies
 *     (openid / email / profile). Basic identity only — no Gmail, Drive,
 *     Calendar or Contacts access is requested anywhere.
 *   - Storage keys: enumerated from every localStorage call in src/,
 *     plus `signal-auth-token` set in src/lib/supabaseClient.ts.
 *   - Processors: Supabase (auth + Postgres), Vercel (hosting), Google
 *     (sign-in + webfonts via index.html), the AI chain in
 *     api/ai-providers.ts (OpenRouter, Google Gemini, an optional
 *     configurable fallback, Anthropic), Tavily (api/server.ts, staff only), Resend (api/services.ts),
 *     Cloudflare Turnstile (src/components/shared/Turnstile.tsx), Sentry
 *     (src/lib/observability.ts, only with a valid DSN) and Airtable
 *     (api/airtable.ts, staff CRM).
 *   - PostHog (src/lib/observability.ts) starts ONLY after Accept on the
 *     consent banner (src/lib/consent.ts, ConsentBanner.tsx); Decline or a
 *     later withdrawal stops it and removes its storage. Events are the
 *     closed SignalEvent list plus page views; identify sends the account
 *     uuid, role and stage only. Autocapture and session recording are off.
 *     No tag manager or advertising pixel is used.
 *
 * If the implementation changes, these documents must change with it.
 */

export const OPERATOR = 'Signal Agency';
import { SIGNAL_EMAIL as LEGAL_EMAIL } from '../../lib/contacts';
export { LEGAL_EMAIL };
export const LEGAL_PHONE = '+44 7552 881221';
/**
 * The operator's postal address, supplied by the operator.
 *
 * It is here because Google's OAuth verification requires a privacy policy
 * that identifies the business behind the app, and because a data-protection
 * notice with no address gives a person no way to write to the controller.
 * Signal is still NOT incorporated, so this is a business address, not a
 * registered office — the two are different things and the copy says so.
 */
export const LEGAL_ADDRESS_LINES = [
  '17 Cinnamon Dr',
  'Trimdon Station',
  'TS29 6NY',
  'United Kingdom',
];

// Bump when a document's substance changes, not on styling edits.
export const LAST_UPDATED = '25 September 2026';

export interface LegalSection {
  id: string;
  heading: string;
  body: ReactNode;
}

export interface LegalDocument {
  slug: 'privacy' | 'terms' | 'cookies';
  title: string;
  standfirst: string;
  sections: LegalSection[];
}

const mail = <a href={`mailto:${LEGAL_EMAIL}`}>{LEGAL_EMAIL}</a>;

/** The postal address as a block, so the three documents cannot drift apart. */
const addressBlock = (
  <p>
    {LEGAL_ADDRESS_LINES.map((line, i) => (
      <span key={line}>
        {line}
        {i < LEGAL_ADDRESS_LINES.length - 1 && <br />}
      </span>
    ))}
  </p>
);

/** Marks something that needs an owner or qualified-legal decision. */
function Note({ children }: { children: ReactNode }) {
  return (
    <div className="legal-note">
      <p>
        <strong>Needs confirmation.</strong> {children}
      </p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  PRIVACY
// ═══════════════════════════════════════════════════════════════════════

export const PRIVACY: LegalDocument = {
  slug: 'privacy',
  title: 'Privacy Policy',
  standfirst:
    'What information Signal collects, why we collect it, and what we do with it.',
  sections: [
    {
      id: 'who-we-are',
      heading: 'Who we are',
      body: (
        <>
          <p>
            {OPERATOR} (&ldquo;Signal&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) is a creator
            management and influencer marketing business. We represent creators, develop
            campaigns with brands, and run the work in between through the Signal platform
            at withsignal.agency.
          </p>
          <p>
            Signal is not currently incorporated as a limited company, so it has no
            company number and no registered office. Its business address is:
          </p>
          {addressBlock}
          <p>
            Signal is based in Durham, England, and operates remotely. An authorised
            partner based in Zimbabwe accesses personal information where needed to manage
            creator and client relationships, maintain the platform and carry out business
            operations.
          </p>
          <p>
            For any question about this policy or your information, contact {mail} or
            call {LEGAL_PHONE}. Written correspondence about your data can be sent to the
            address above.
          </p>
        </>
      ),
    },
    {
      id: 'information-we-collect',
      heading: 'Information we collect',
      body: (
        <>
          <h3>Information you give us</h3>
          <p>When you create a creator account and complete registration, we collect:</p>
          <ul>
            <li>your name;</li>
            <li>your email address;</li>
            <li>your content niche or category;</li>
            <li>your social handles on the platforms you create for (Instagram, TikTok, YouTube);</li>
            <li>an invite code, where your account was invited.</li>
          </ul>
          <p>
            If you continue into the optional profile and onboarding steps, you may also
            provide a short biography, your country, follower or subscriber counts and an
            engagement rate. These are used to match you to relevant opportunities and to
            generate your media kit. They are optional and you can leave them blank.
          </p>

          <h3>Information from Google Sign-In</h3>
          <p>
            If you choose &ldquo;Continue with Google&rdquo;, Google sends us
            <strong> only basic identity information</strong>: your name, your email
            address, your profile picture and your Google account identifier.
          </p>
          <p>
            Signal does <strong>not</strong> request or receive access to Gmail, Google
            Drive, Google Calendar, your contacts, or any other Google service or data. We
            request only the standard sign-in scopes, and we cannot read anything else in
            your Google account.
          </p>
          <p>
            We use this information to create and identify your Signal account, to
            pre-fill your name on the registration form, and to show your profile picture
            inside the platform. It is stored with your Signal profile as described under
            retention below. It is not sold, and it is not shared for advertising.
          </p>

          <h3>Information created by using Signal</h3>
          <p>
            As you use the platform we hold records of the work itself: opportunities you
            are shown and express interest in or decline, campaigns and deliverables you
            are part of, briefs and content submitted for review, approval decisions,
            messages and notes exchanged through the platform, and payment status
            information for work completed with Signal.
          </p>
          <p>
            We record certain administrative actions in an audit log — for example when a
            member of Signal staff approves an account or changes an opportunity — so that
            those decisions are accountable.
          </p>

          <h3>Authentication and security information</h3>
          <p>
            Our authentication provider processes your login credentials and issues a
            session token stored in your browser. Signal never sees or stores your
            password: passwords are handled entirely by the authentication provider, and
            if you sign in with Google we never receive a password at all.
          </p>

          <h3>AI assistant</h3>
          <p>
            The platform includes an AI assistant. When you use it, the text of your
            request, and any profile context the feature needs, is sent to our server and
            on to an AI provider that generates the response. We try OpenRouter first
            (which routes the request to the model provider it selects); if that is
            unavailable, Google&rsquo;s Gemini API, and then Anthropic. Some staff tools also send
            a search query to Tavily. Do not put information into the assistant that you
            would not want processed by those providers.
          </p>
          <p>
            The assistant explains, checks and suggests; it does not make decisions, send
            anything, or change your account. Before a request leaves our server, email
            addresses, phone numbers and card or bank numbers are removed from it. If you
            choose &ldquo;Fill from a screenshot&rdquo;, the screenshot you pick is sent to a
            provider that can read images (Google&rsquo;s Gemini API, or Anthropic) so the
            figures can be typed in for you; the assistant does not store it. Figures are only
            saved when you save them, and Signal still verifies them.
          </p>

          <h3>Product analytics — only if you agree</h3>
          <p>
            When you first visit, we ask whether you are happy for us to measure how Signal
            is used. Only if you choose <strong>Accept</strong> do we record which pages
            you view and which steps you complete (for example submitting an application,
            expressing interest in an opportunity, or content being approved), together
            with a random identifier stored in your browser. If you are signed in, we also
            record your Signal account identifier, whether you are a creator or staff, and
            your stage with Signal. We do not record your name, email address, what you
            type, or fee amounts (at most a fee range), and we do not record your
            session. This is processed by our analytics provider, PostHog. If you choose{' '}
            <strong>Decline</strong>, none of this happens and everything works the same.
            You can change your choice at any time from <strong>Cookie settings</strong> at
            the foot of the website.
          </p>

          <h3>What we do not collect</h3>
          <p>
            Signal does not run advertising pixels, tag managers or session-replay tools on
            this website, and runs analytics only with your agreement. When something breaks, a technical
            error report (what failed and where, with email addresses and tokens removed)
            may be sent to our error-monitoring provider. Signal configures it not to
            attach your IP address, cookies or what you typed. We do not build advertising profiles,
            and we do not track you across other websites. We take no payments through
            this website, so no card or bank details are collected here.
          </p>
        </>
      ),
    },
    {
      id: 'why-we-use-it',
      heading: 'Why we use your information',
      body: (
        <>
          <ul>
            <li>To create your account, authenticate you, and keep your session secure.</li>
            <li>To review applications to join the Signal roster.</li>
            <li>To match creators to brand opportunities that fit their work.</li>
            <li>To run campaigns: briefs, deliverables, approvals and timelines.</li>
            <li>To generate your media kit and show your performance back to you.</li>
            <li>To administer payment for work completed through Signal.</li>
            <li>To communicate with you about your account, opportunities and campaigns.</li>
            <li>To keep the platform secure and investigate misuse.</li>
            <li>To meet legal, accounting and record-keeping obligations.</li>
          </ul>
          <Note>
            The lawful basis for each purpose under UK GDPR (typically contract,
            legitimate interests or legal obligation) should be confirmed with a qualified
            adviser and set out here. This policy describes what actually happens; it does
            not assert a legal basis that has not been reviewed.
          </Note>
        </>
      ),
    },
    {
      id: 'sharing',
      heading: 'Who we share it with',
      body: (
        <>
          <p>We do not sell your personal information. We share it in these situations:</p>
          <h3>Service providers</h3>
          <ul>
            <li>
              <strong>Supabase</strong> — authentication and the database where your
              account and platform records are stored.
            </li>
            <li>
              <strong>Vercel</strong> — hosting and delivery of this website and platform.
            </li>
            <li>
              <strong>Google</strong> — only if you choose to sign in with Google, and to
              serve the webfonts used on this site.
            </li>
            <li>
              <strong>OpenRouter</strong>, <strong>Google</strong> (Gemini API) and{' '}
              <strong>Anthropic</strong> — only when you use the AI assistant, as described
              above. <strong>Tavily</strong> — search queries from staff research tools.
            </li>
            <li>
              <strong>Resend</strong> — delivers the emails Signal sends you about your
              application (your name and email address, and the message itself).
            </li>
            <li>
              <strong>Cloudflare Turnstile</strong> — checks that sign-in and password-reset
              requests come from a person, not a bot. Your browser contacts Cloudflare
              for this on those pages.
            </li>
            <li>
              <strong>Sentry</strong> — error monitoring, as described above.
            </li>
            <li>
              <strong>PostHog</strong> — product analytics, only if you accept it, as
              described above.
            </li>
            <li>
              <strong>Airtable</strong> — Signal staff keep creator and brand
              relationship records (contact details, deals and follow-ups) there. It is
              reached only by staff, through our server.
            </li>
          </ul>

          <h3>Brands and partners</h3>
          <p>
            When you express interest in an opportunity, or take part in a campaign, we
            share what the brand needs in order to work with you — typically your name,
            handles, relevant audience information and the deliverables agreed. We do not
            share your email address, account credentials or unrelated profile information
            with brands without telling you.
          </p>

          <h3>Legal</h3>
          <p>
            We may disclose information where we are legally required to, or to establish,
            exercise or defend legal claims.
          </p>

          <Note>
            Several of these providers may process or store data outside the UK. Supabase
            and Vercel depend on the region each project is configured in; OpenRouter,
            Google, Anthropic, Tavily, Resend, Sentry, PostHog, Cloudflare and Airtable
            each have their own processing locations. Signal&rsquo;s analytics is set up to
            send to PostHog&rsquo;s EU cloud unless configured otherwise; the live setting
            should be confirmed. Google&rsquo;s terms for the Gemini API differ
            between its free and paid tiers, including whether submitted content may be
            used to improve Google&rsquo;s products; which tier Signal uses should be
            confirmed. The actual regions, whether each provider has a data processing
            agreement in place, and the transfer safeguards relied on should be confirmed
            and stated here. This policy does not assert any of them until they are.
          </Note>
        </>
      ),
    },
    {
      id: 'retention',
      heading: 'How long we keep it',
      body: (
        <>
          <p>
            We keep your information for as long as your account is active and for as long
            as is reasonably necessary for the purposes described in this policy —
            including running and closing out campaigns you were part of, resolving
            disputes, and meeting legal, tax and accounting obligations. When information
            is no longer needed for any of those purposes, we delete it or stop being able
            to identify you from it.
          </p>
          <Note>
            Signal has not yet set formal retention periods for each category of
            information. A written retention schedule should be established — in
            particular for campaign records, audit logs and financial records — and
            summarised here. We have deliberately not published specific periods that are
            not yet decided.
          </Note>
        </>
      ),
    },
    {
      id: 'security',
      heading: 'Security',
      body: (
        <>
          <p>
            Access to platform data is controlled at the database level, so an account can
            reach only the records it is entitled to. Passwords are handled by our
            authentication provider and are never stored by Signal. Traffic to the site is
            served over HTTPS. Administrative actions are recorded in an audit log.
          </p>
          <p>
            No service can promise perfect security. If you believe your account has been
            compromised, contact {mail} as soon as possible.
          </p>
        </>
      ),
    },
    {
      id: 'your-rights',
      heading: 'Your rights and choices',
      body: (
        <>
          <p>
            Depending on where you live, you may have rights over your personal
            information — including to ask for a copy of it, to have inaccurate
            information corrected, to ask for deletion, to object to or restrict certain
            processing, and to ask for your information in a portable format.
          </p>
          <p>
            You can correct most of your profile information yourself in the platform
            settings. For anything else, including account deletion, email {mail} and we
            will respond. We may need to verify your identity first, and we may need to
            keep some information where we have a legal reason to.
          </p>
          <p>
            If you are in the UK and are unhappy with how we have handled your
            information, you can complain to the Information Commissioner&rsquo;s Office
            at{' '}
            <a href="https://ico.org.uk" target="_blank" rel="noopener noreferrer">
              ico.org.uk
            </a>
            .
          </p>
        </>
      ),
    },
    {
      id: 'google-data-deletion',
      heading: 'Deleting data obtained through Google Sign-In',
      body: (
        <>
          <p>
            If you signed in with Google and want the information we received from Google
            removed, email {mail} and ask us to delete your Signal account. This removes
            the name, email address, profile picture and Google account identifier we hold
            for you, subject to any records we are legally required to keep.
          </p>
          <p>
            You can also disconnect Signal from your Google account at any time in your
            Google account&rsquo;s security settings. Disconnecting stops future sign-ins
            but does not by itself delete the Signal account, so email us as well if you
            want it removed.
          </p>
        </>
      ),
    },
    {
      id: 'storage-tech',
      heading: 'Cookies and browser storage',
      body: (
        <>
          <p>
            Signal does not use advertising or analytics cookies. We use a small amount of
            browser storage that is necessary to sign you in and to remember basic
            preferences. This is set out in full in our{' '}
            <a href="/cookies">Cookie Policy</a>.
          </p>
        </>
      ),
    },
    {
      id: 'age',
      heading: 'Age',
      body: (
        <>
          <p>
            Signal is for people aged <strong>18 or over</strong>. We do not knowingly
            create accounts for anyone under 18. If you believe someone under 18 has an
            account, contact {mail} and we will close it and delete their information.
          </p>
        </>
      ),
    },
    {
      id: 'changes',
      heading: 'Changes to this policy',
      body: (
        <p>
          We will update this policy when the platform changes. The date at the top of
          this page shows when it was last revised. If a change materially affects how we
          use your information, we will tell account holders directly rather than relying
          on this page alone.
        </p>
      ),
    },
    {
      id: 'contact',
      heading: 'Contact',
      body: (
        <>
          <p>
            Questions about this policy, or about your information, go to {mail} or{' '}
            {LEGAL_PHONE}. You can also write to us at:
          </p>
          {addressBlock}
        </>
      ),
    },
  ],
};

// ═══════════════════════════════════════════════════════════════════════
//  COOKIES
// ═══════════════════════════════════════════════════════════════════════

export const COOKIES: LegalDocument = {
  slug: 'cookies',
  title: 'Cookie Policy',
  standfirst:
    'Signal uses no advertising tracking, and measures usage only if you agree. Here is exactly what is stored in your browser and why.',
  sections: [
    {
      id: 'summary',
      heading: 'Summary',
      body: (
        <>
          <p>
            Signal does not set advertising cookies or tracking pixels, and does not use a
            tag manager or session-replay tool. Nothing on this site follows you to other
            websites.
          </p>
          <p>
            We use a small amount of browser storage that is{' '}
            <strong>strictly necessary</strong> to keep you signed in, plus a few{' '}
            <strong>functional</strong> entries that remember preferences. These are not
            optional, because the site cannot work without them.
          </p>
          <p>
            <strong>Analytics</strong> is the only optional category. It is off until you
            choose <strong>Accept</strong> on the banner shown on your first visit, and you
            can change your mind at any time from <strong>Cookie settings</strong>.
          </p>
        </>
      ),
    },
    {
      id: 'what-we-store',
      heading: 'What is stored',
      body: (
        <>
          <p>
            The strictly necessary and functional entries are stored using your
            browser&rsquo;s <strong>local storage</strong>, not cookies. They stay on your
            device until you sign out or clear your browser data, and they are not
            transmitted to advertising networks.
          </p>
          <div className="legal-table-wrap">
            <table>
              <caption className="sr-only">
                Browser storage used by Signal, with purpose and category
              </caption>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Purpose</th>
                  <th scope="col">Category</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><code>signal-auth-token</code></td>
                  <td>
                    Your signed-in session, issued by our authentication provider. Without
                    it you would be signed out on every page load.
                  </td>
                  <td>Strictly necessary</td>
                </tr>
                <tr>
                  <td><code>signal_consent</code></td>
                  <td>
                    Remembers whether you accepted or declined analytics, so you are not
                    asked on every page.
                  </td>
                  <td>Strictly necessary</td>
                </tr>
                <tr>
                  <td><code>signal_login_intent</code></td>
                  <td>
                    Records that you chose the agency portal, so the correct authorisation
                    check runs after you sign in. Cleared once used.
                  </td>
                  <td>Strictly necessary</td>
                </tr>
                <tr>
                  <td><code>signal_new_creator</code></td>
                  <td>
                    Marks a Google sign-in as a new creator application so registration is
                    shown once your session exists.
                  </td>
                  <td>Strictly necessary</td>
                </tr>
                <tr>
                  <td><code>signal_invite_code</code></td>
                  <td>Holds an invite code you entered so it survives the sign-in redirect.</td>
                  <td>Functional</td>
                </tr>
                <tr>
                  <td><code>signal_session_hint</code></td>
                  <td>
                    A small non-authoritative snapshot (your role and display name) used
                    only to draw the correct interface immediately on load instead of a
                    blank screen. It grants no access.
                  </td>
                  <td>Functional</td>
                </tr>
                <tr>
                  <td><code>signal_theme</code>, <code>signal_theme_chosen</code></td>
                  <td>Remembers whether you chose the light or dark interface, and that you made the choice (otherwise the light interface is used).</td>
                  <td>Functional</td>
                </tr>
                <tr>
                  <td>
                    <code>signal_welcome_…</code>, <code>signal_tour_done_…</code>,{' '}
                    <code>signal_onboarding_done_…</code>
                  </td>
                  <td>
                    Remember that you have already seen the welcome screen, product tour
                    or onboarding, so they are not shown repeatedly.
                  </td>
                  <td>Functional</td>
                </tr>
                <tr>
                  <td><code>scheduledPosts</code>, <code>signal_pitched_matches</code></td>
                  <td>
                    Hold working state for planning tools inside the platform so your work
                    is not lost on refresh.
                  </td>
                  <td>Functional</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3>Only if you accept analytics</h3>
          <div className="legal-table-wrap">
            <table>
              <caption className="sr-only">
                Analytics storage, set only after you accept analytics
              </caption>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Purpose</th>
                  <th scope="col">Category</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><code>ph_&lt;project&gt;_posthog</code> (cookie and local storage)</td>
                  <td>
                    A random identifier and session marker set by PostHog, our analytics
                    provider, so visits can be counted without knowing who you are. Kept
                    for up to a year, and removed straight away if you decline later.
                  </td>
                  <td>Analytics</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Entries ending in <code>…</code> are stored once per account, with your account
            identifier appended to the name.
          </p>
        </>
      ),
    },
    {
      id: 'third-parties',
      heading: 'Third parties',
      body: (
        <>
          <p>
            These third parties are contacted by your browser when you use this site:
          </p>
          <ul>
            <li>
              <strong>Google Fonts</strong> serves the typefaces used across the site. Your
              browser requests the font files from Google, which means Google receives your
              IP address and basic request information. No cookie is set by Signal for
              this.
            </li>
            <li>
              <strong>Google Sign-In</strong> is contacted only if you choose to sign in
              with Google, and only at that point. Google may set its own cookies on its
              own domains as part of signing you in; those are governed by Google&rsquo;s
              privacy policy, not ours.
            </li>
            <li>
              <strong>Cloudflare Turnstile</strong> runs on the sign-in and password-reset
              forms to tell people from bots. Your browser loads it from Cloudflare, which
              receives your IP address and browser information for that check. Signal sets
              no cookie for it.
            </li>
            <li>
              <strong>Sentry</strong> receives a technical error report if something in the
              app fails. Signal configures it not to attach cookies, IP addresses or what
              you typed, and it sets no cookie. As with any web request, Sentry&rsquo;s
              servers see the connection&rsquo;s IP address.
            </li>
            <li>
              <strong>PostHog</strong> receives analytics events and sets the storage listed
              above — only after you choose Accept.
            </li>
          </ul>
          <Note>
            Serving the fonts from Signal&rsquo;s own domain instead of Google Fonts would
            remove the only third-party request made on the marketing pages. This is a
            straightforward improvement worth considering.
          </Note>
        </>
      ),
    },
    {
      id: 'managing',
      heading: 'Managing storage',
      body: (
        <>
          <p>
            You can clear this storage at any time through your browser&rsquo;s settings
            for site data, and signing out of Signal clears your session. Clearing the
            strictly necessary entries will sign you out and you will need to sign in
            again. Blocking site data entirely will prevent Signal from keeping you signed
            in.
          </p>
          <p>
            You can change your analytics choice at any time. Declining removes the
            analytics storage listed above straight away.
          </p>
          <p>
            <button type="button" className="legal-consent-btn" onClick={openConsentSettings}>
              Change cookie settings
            </button>
          </p>
        </>
      ),
    },
    {
      id: 'cookie-contact',
      heading: 'Contact',
      body: <p>Questions about this policy go to {mail}.</p>,
    },
  ],
};

// ═══════════════════════════════════════════════════════════════════════
//  TERMS
// ═══════════════════════════════════════════════════════════════════════

export const TERMS: LegalDocument = {
  slug: 'terms',
  title: 'Terms of Service',
  standfirst:
    'The terms for using the Signal website and platform. Separate written agreements govern representation and individual campaigns.',
  sections: [
    {
      id: 'about',
      heading: 'About these terms',
      body: (
        <>
          <p>
            These terms cover your use of the Signal website and the Signal platform,
            operated by {OPERATOR}. By using the site or holding a Signal account, you
            agree to them.
          </p>
          <p>
            <strong>
              These terms do not replace Signal&rsquo;s separate agreements.
            </strong>{' '}
            Creator representation, individual brand campaigns, statements of work, fees
            and commercial obligations are governed by separate written agreements between
            Signal and the creator or brand concerned. Where such an agreement covers a
            particular engagement, that agreement controls that engagement and these terms
            cover only your use of the website and platform.
          </p>
        </>
      ),
    },
    {
      id: 'eligibility',
      heading: 'Eligibility',
      body: (
        <>
          <p>
            You must be <strong>18 or over</strong> to hold a Signal account. Access to the
            platform is reviewed — applying does not guarantee acceptance onto the roster,
            and Signal may decline or revoke access at its discretion.
          </p>
        </>
      ),
    },
    {
      id: 'accounts',
      heading: 'Your account',
      body: (
        <>
          <p>
            Keep your login details secure and do not share your account. You are
            responsible for activity under your account. Tell us promptly at {mail} if you
            think it has been compromised.
          </p>
          <p>
            The information you give us — your identity, your handles, your audience
            figures — must be accurate and kept up to date. Brands rely on it when deciding
            who to work with, and inaccurate information is grounds for removing access.
          </p>
        </>
      ),
    },
    {
      id: 'acceptable-use',
      heading: 'Acceptable use',
      body: (
        <>
          <p>You agree not to:</p>
          <ul>
            <li>misrepresent your identity, audience or performance;</li>
            <li>use the platform unlawfully, or for harassment, fraud or abuse;</li>
            <li>attempt to access accounts, data or areas you are not entitled to;</li>
            <li>disrupt, probe or overload the platform or its infrastructure;</li>
            <li>scrape or bulk-extract data from the platform;</li>
            <li>upload malicious code, or content you do not have the rights to;</li>
            <li>
              share confidential brief, campaign or brand information outside the platform
              where you have been asked to keep it confidential.
            </li>
          </ul>
        </>
      ),
    },
    {
      id: 'opportunities',
      heading: 'Opportunities and campaigns',
      body: (
        <>
          <p>
            Opportunities shown in the platform are invitations to express interest. They
            are not offers, and expressing interest does not create a binding agreement.
            A campaign only becomes binding when it is agreed in writing under the relevant
            separate agreement.
          </p>
          <p>
            <strong>
              Signal does not guarantee opportunities, campaigns, bookings, income or any
              particular result.
            </strong>{' '}
            The volume and value of work available depends on brand demand and on fit, and
            neither is within Signal&rsquo;s control. Nothing on this site or in the
            platform should be read as a promise of earnings.
          </p>
          <p>
            Brands engaging Signal do so under a separate campaign agreement covering
            scope, deliverables, usage rights, exclusivity, fees and timings.
          </p>
        </>
      ),
    },
    {
      id: 'content',
      heading: 'Content and intellectual property',
      body: (
        <>
          <h3>Your content</h3>
          <p>
            You keep ownership of the content and materials you upload. You grant Signal
            permission to host, process and display that content within the platform so we
            can operate the service — for example showing a draft to the brand reviewing
            it, or assembling your media kit.
          </p>
          <p>
            Any wider licence to a brand — usage rights, paid media, exclusivity, duration
            — is granted only through the relevant campaign agreement, not through these
            terms.
          </p>
          <h3>Our content</h3>
          <p>
            The Signal name, branding, website and platform, and their design and code,
            belong to Signal. You may not copy or reuse them beyond normal use of the
            service.
          </p>
        </>
      ),
    },
    {
      id: 'payments',
      heading: 'Payments',
      body: (
        <>
          <p>
            <strong>There is no purchase or checkout on this website.</strong> You cannot
            buy anything here, and no card or bank details are collected by this site.
            Because there is no purchase, there is no website refund process.
          </p>
          <p>
            Fees for campaigns, creator compensation, invoicing, cancellation, deposits and
            any refunds are dealt with entirely in the separate written agreement covering
            that engagement. If you have a question about payment for specific work, raise
            it under that agreement or contact {mail}.
          </p>
        </>
      ),
    },
    {
      id: 'availability',
      heading: 'Availability and changes',
      body: (
        <p>
          We aim to keep the platform available but do not guarantee uninterrupted access.
          We may change, suspend or withdraw features, and we may carry out maintenance.
          We may update these terms; if a change is material we will make that clear rather
          than relying on a silent edit.
        </p>
      ),
    },
    {
      id: 'suspension',
      heading: 'Suspension and termination',
      body: (
        <p>
          You may stop using Signal at any time and can ask us to close your account. We
          may suspend or end access where these terms are breached, where there is a
          security or legal risk, or where a representation relationship ends. Ending
          platform access does not by itself end obligations under a separate
          representation or campaign agreement.
        </p>
      ),
    },
    {
      id: 'third-party',
      heading: 'Third-party services',
      body: (
        <p>
          The platform relies on third-party services, including our authentication and
          hosting providers and, for the AI assistant, third-party model and search
          providers. Their own terms apply to their services, and we are not responsible
          for them. Social platforms such as Instagram, TikTok and YouTube are independent
          of Signal and are not affiliated with or endorsing Signal.
        </p>
      ),
    },
    {
      id: 'disclaimers',
      heading: 'Disclaimers and liability',
      body: (
        <>
          <p>
            The platform is provided on an &ldquo;as is&rdquo; basis. To the extent
            permitted by law, we exclude implied warranties, and we are not liable for
            indirect or consequential loss, or for loss of profit, revenue, opportunity or
            data arising from your use of the website or platform.
          </p>
          <p>
            Nothing in these terms limits liability that cannot lawfully be limited —
            including liability for death or personal injury caused by negligence, or for
            fraud.
          </p>
          <Note>
            The liability limits and the governing law and jurisdiction for these terms
            have not been set, because Signal&rsquo;s operating jurisdiction and structure
            are not yet fixed. Both need input from a qualified adviser before these terms
            are relied on commercially. No governing-law clause has been invented here.
          </Note>
        </>
      ),
    },
    {
      id: 'privacy-link',
      heading: 'Privacy',
      body: (
        <p>
          How we handle your information is set out in our{' '}
          <a href="/privacy">Privacy Policy</a>, and browser storage is covered in our{' '}
          <a href="/cookies">Cookie Policy</a>.
        </p>
      ),
    },
    {
      id: 'terms-contact',
      heading: 'Contact',
      body: (
        <>
          <p>
            Questions about these terms go to {mail} or {LEGAL_PHONE}. {OPERATOR} operates
            from:
          </p>
          {addressBlock}
        </>
      ),
    },
  ],
};

export const LEGAL_DOCS: Record<string, LegalDocument> = {
  privacy: PRIVACY,
  terms: TERMS,
  cookies: COOKIES,
};
