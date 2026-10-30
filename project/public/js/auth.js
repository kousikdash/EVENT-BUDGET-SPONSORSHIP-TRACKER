(() => {
  let application;
  let configuration;
  let account;

  async function initialize() {
    const response = await fetch("/api/config");
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "Could not load sign-in configuration.");
    }

    configuration = result;
    application = new msal.PublicClientApplication({
      auth: {
        clientId: configuration.clientId,
        authority: `https://login.microsoftonline.com/${configuration.tenantId}`,
        redirectUri: window.location.origin
      },
      cache: { cacheLocation: "sessionStorage" }
    });
    await application.initialize();

    const redirectResult = await application.handleRedirectPromise();
    account = redirectResult?.account || application.getAllAccounts()[0] || null;
  }

  function signIn() {
    return application.loginRedirect({
      scopes: ["openid", "profile", configuration.apiScope]
    });
  }

  function signOut() {
    return application.logoutRedirect({ account });
  }

  async function getAccessToken() {
    if (!account) {
      throw new Error("Sign in with Microsoft before using EventLedger.");
    }

    try {
      const result = await application.acquireTokenSilent({
        scopes: [configuration.apiScope],
        account
      });
      return result.accessToken;
    } catch (error) {
      if (error instanceof msal.InteractionRequiredAuthError) {
        await application.acquireTokenRedirect({
          scopes: [configuration.apiScope],
          account
        });
        return "";
      }
      throw error;
    }
  }

  window.EventLedgerAuth = {
    getAccessToken,
    initialize,
    isAuthenticated: () => Boolean(account),
    signIn,
    signOut,
    user: () => account
  };
})();
