import { NavLink } from "react-router-dom";

function Icon({ name }) {
  const paths = {
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></>,
    expenses: <><path d="M3 7h18M6 3v4M18 3v4"/><rect x="3" y="7" width="18" height="14" rx="3"/><path d="M7 12h6M7 16h10"/></>,
    chat: <><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/><path d="M8 11h8M8 15h5"/></>,
    documents: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></>,
  };

  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export default function Navbar() {
  const linkClass = ({ isActive }) =>
    isActive ? "nav-link nav-link-active" : "nav-link";

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>Expy</span>
        </NavLink>
        <nav className="nav-links" aria-label="Main navigation">
          <NavLink to="/" end className={linkClass}>
            <Icon name="dashboard" />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/expenses" className={linkClass}>
            <Icon name="expenses" />
            <span>Expenses</span>
          </NavLink>
          <NavLink to="/chat" className={linkClass}>
            <Icon name="chat" />
            <span>Chat</span>
          </NavLink>
          <NavLink to="/documents" className={linkClass}>
            <Icon name="documents" />
            <span>Documents</span>
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
