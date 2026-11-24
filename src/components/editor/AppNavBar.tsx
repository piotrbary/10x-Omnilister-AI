interface AppNavBarProps {
  user: { email: string; isModerator?: boolean } | null;
  onSignIn: () => void;
  onBrowseObjects: () => void;
  onNewProject: () => void;
}

const navItemClass =
  "rounded-[var(--dt-radius-sm)] px-2.5 py-[5px] text-[13px] font-normal text-ds-on-night-muted no-underline transition-colors hover:bg-ds-on-night/10 hover:text-ds-on-night focus-visible:shadow-ds-focus";

export default function AppNavBar({ user, onSignIn, onBrowseObjects, onNewProject }: AppNavBarProps) {
  return (
    <nav className="border-ds-on-night/10 bg-ds-night flex h-12 shrink-0 items-center border-b px-5">
      {/* Logo */}
      <span className="text-ds-on-night mr-7 cursor-default text-sm font-bold tracking-[-0.01em] whitespace-nowrap">
        Omnilister AI
      </span>

      {/* Nav actions */}
      <div className="flex flex-1 gap-1">
        <button onClick={onNewProject} className={`${navItemClass} cursor-pointer`}>
          + Nowy
        </button>

        {user && (
          <button onClick={onBrowseObjects} className={`${navItemClass} cursor-pointer`}>
            Obiekty
          </button>
        )}

        {user?.isModerator && (
          <a href="/moderation" className={navItemClass}>
            Moderacja
          </a>
        )}
      </div>

      {/* Right side */}
      <div className="flex shrink-0 items-center gap-3">
        {user ? (
          <>
            <span className="text-ds-on-night-muted max-w-[200px] truncate text-xs">{user.email}</span>
            <form method="POST" action="/api/auth/signout" className="m-0 p-0">
              <button
                type="submit"
                className="border-ds-on-night/25 text-ds-on-night-muted hover:border-ds-on-night/50 hover:text-ds-on-night focus-visible:shadow-ds-focus cursor-pointer rounded-[var(--dt-radius-sm)] border px-2.5 py-1 text-xs transition-colors"
              >
                Wyloguj
              </button>
            </form>
          </>
        ) : (
          <button
            onClick={onSignIn}
            className="bg-ds-primary text-ds-on-primary hover:bg-ds-primary-hover focus-visible:shadow-ds-focus cursor-pointer rounded-[var(--dt-radius-sm)] px-3.5 py-[5px] text-[13px] font-semibold transition-colors"
          >
            Zaloguj się
          </button>
        )}
      </div>
    </nav>
  );
}
