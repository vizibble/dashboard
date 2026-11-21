export function CookiePolicyPage() {
  return (
    <article className="mx-auto max-w-3xl">
      <header className="border-border space-y-3 border-b pb-8">
        <h1 className="text-foreground m-0 text-3xl font-bold tracking-tight sm:text-4xl">Cookie Policy</h1>
        <p className="text-muted-foreground m-0 text-sm">Last updated: 21 November 2026</p>
      </header>
      <div className="text-foreground/90 mt-8 space-y-8 text-sm leading-relaxed sm:text-base">
        <section>
          <h2 className="text-foreground text-xl font-semibold">1. Introduction</h2>
          <p>
            This Cookie Policy explains how Vizibble Systems Tech Pvt. Ltd. (&quot;Vizibble&quot;,
            &quot;we&quot;, &quot;us&quot; or &quot;our&quot;) uses cookies and similar browser storage
            technologies when you visit our website or use our platform.
          </p>
          <p>
            We use these technologies primarily to support essential functionality, maintain secure sessions
            and remember certain preferences.
          </p>
        </section>
        <section>
          <h2 className="text-foreground text-xl font-semibold">2. What Are Cookies and Browser Storage?</h2>
          <p>
            Cookies are small text files that websites store in your browser. They can help websites remember
            information between visits or maintain your session while you are signed in.
          </p>
          <p>
            Web applications may also use browser storage technologies such as <code>localStorage</code> and{' '}
            <code>sessionStorage</code>. These allow information such as interface preferences or temporary
            application state to be stored in your browser.
          </p>
          <p>
            Although they serve similar purposes, browser storage and cookies work differently. This policy
            covers both where they are used by our services.
          </p>
        </section>
        <section>
          <h2 className="text-foreground text-xl font-semibold">3. How We Use These Technologies</h2>
          <p>
            Depending on the features you use, Vizibble may use cookies and browser storage for the following
            purposes:
          </p>
          <ul className="list-disc space-y-2 pl-6">
            <li>
              <strong>Essential functionality:</strong> Maintaining sign-in sessions, authenticating users and
              supporting secure access to the platform.
            </li>
            <li>
              <strong>Security:</strong> Supporting session verification and protecting application
              interactions against unauthorised activity.
            </li>
            <li>
              <strong>Preferences:</strong> Remembering settings such as your selected theme or other
              interface preferences, where supported.
            </li>
            <li>
              <strong>Application functionality:</strong> Retaining certain temporary states or dashboard
              preferences to make the platform easier to use.
            </li>
          </ul>
        </section>
        <section>
          <h2 className="text-foreground text-xl font-semibold">4. Essential Technologies</h2>
          <p>
            Some cookies and storage mechanisms are necessary for the website and platform to operate. For
            example, authentication cookies may be used to keep you signed in and maintain your session.
          </p>
          <p>
            Disabling these technologies through your browser may affect certain features, including signing
            in or accessing protected areas of the platform.
          </p>
        </section>
        <section>
          <h2 className="text-foreground text-xl font-semibold">5. Analytics and Advertising</h2>
          <p>
            We do not sell personal information or use browsing information for cross-site targeted
            advertising.
          </p>
          <p>
            If we introduce analytics or other optional tracking technologies in the future, we will update
            this policy to explain their purpose and use.
          </p>
        </section>
        <section>
          <h2 className="text-foreground text-xl font-semibold">6. Managing Cookies and Browser Storage</h2>
          <p>
            Most browsers allow you to view, block or delete cookies through their settings. You can also
            clear locally stored website data through your browser.
          </p>
          <p>
            Please be aware that blocking or deleting essential cookies and storage may affect your ability to
            sign in or use certain platform features. Removing stored preferences may also reset your
            interface settings.
          </p>
        </section>
        <section>
          <h2 className="text-foreground text-xl font-semibold">7. Changes to This Policy</h2>
          <p>
            We may update this Cookie Policy as our website, platform or use of browser technologies changes.
            Any updates will be published on this page with a revised last-updated date.
          </p>
        </section>
        <section>
          <h2 className="text-foreground text-xl font-semibold">8. Contact Us</h2>
          <p>
            If you have questions about this Cookie Policy or how we use cookies and similar technologies, you
            can contact us:
          </p>
          <div className="border-border mt-4 space-y-1 border-l-2 pl-4">
            <p className="text-foreground font-medium">Vizibble Systems Tech Pvt. Ltd.</p>
            <p>
              Email:{' '}
              <a href="mailto:contact@vizibble.in" className="text-primary hover:underline">
                contact@vizibble.in
              </a>
            </p>
            <p>
              Website:{' '}
              <a href="https://vizibble.in" className="text-primary hover:underline">
                vizibble.in
              </a>
            </p>
            <p>India</p>
          </div>
        </section>
      </div>
    </article>
  );
}
