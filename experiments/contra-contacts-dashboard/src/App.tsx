import { useEffect, useMemo, useState } from "react";
import { assets } from "./assets";

const asset = (name: string) => assets[name] ?? "";

const icons = {
  contra: asset("1cd58.svg"),
  collapse: asset("ddaec.svg"),
  workspaceMenu: asset("66ee9.svg"),
  plus: asset("da85d.svg"),
  top100: asset("4502c.svg"),
  home: asset("2cc82.svg"),
  dashboard: asset("cba64.svg"),
  notifications: asset("ff709.svg"),
  messages: asset("584ec.svg"),
  profile: asset("b0fa3.svg"),
  discovered: asset("f8070.svg"),
  account: asset("88179.svg"),
  cards: asset("c07df.svg"),
  work: asset("aa59d.svg"),
  chevronUp: asset("89002.svg"),
  more: asset("7a62f.svg"),
  addPerson: asset("ac5d4.svg"),
  menu: asset("5c0d6.svg"),
  search: asset("72c21.svg"),
  filter: asset("4d170.svg"),
  sort: asset("40570.svg"),
  tagMenu: asset("5ed2a.svg"),
  pin: asset("1eb76.svg"),
  locationMenu: asset("991e7.svg"),
  progress: asset("a6b54.svg"),
  expand: asset("906ec.svg"),
  contraFooter: asset("9b260.svg"),
  mobbin: asset("a41da.svg"),
};

type Contact = {
  name: string;
  description: string;
  avatar: string;
  connection: string;
  recommendation?: string;
  tags: string[];
  location?: string;
  timezone?: string;
};

const initialContacts: Contact[] = [
  {
    name: "Praveen Kumar",
    description: "Product Designer",
    avatar: "ebcdd.png",
    connection: "Following",
    tags: ["Product Designer"],
    location: "Bengaluru, India",
    timezone: "GMT +5:30",
  },
  {
    name: "Namu Park",
    description: "Product designer with founder experience",
    avatar: "345f7.png",
    connection: "Following",
    tags: ["Product Designer"],
    location: "New York, USA",
    timezone: "GMT -4",
  },
  {
    name: "Oğuz Bülbül",
    description: "UI & Product Design Expert",
    avatar: "6b1a9.png",
    connection: "Following",
    tags: ["Product Designer"],
    location: "Turkey",
    timezone: "GMT +3",
  },
  {
    name: "Sam Lee",
    description: "Motion Designer bringing ideas to life through animations",
    avatar: "72607.png",
    connection: "Collaborator",
    recommendation: "Recommended you",
    tags: ["Motion Designer"],
    location: "Menlo Park, USA",
    timezone: "GMT -7",
  },
  {
    name: "Michelle Wong",
    description: "Branding & Design | Bold Strategy, Branding with Bite.",
    avatar: "61b7a.png",
    connection: "Following",
    tags: ["Brand Designer"],
    location: "Toronto, Canada",
    timezone: "GMT -4",
  },
  {
    name: "Renee Dominique",
    description: "Social Media Strategist For Brands & Businesses",
    avatar: "83f32.png",
    connection: "Following",
    tags: ["Social Media Strategist"],
    location: "Dallas, USA",
    timezone: "GMT -5",
  },
  {
    name: "Dawid Legierski",
    description: "3D, Motion, Branding, Product Design, Creative Development",
    avatar: "49503.png",
    connection: "Following",
    tags: ["3D Designer", "Motion Designer"],
    location: "Szczecin, Poland",
    timezone: "GMT +2",
  },
  {
    name: "Mateusz Scopel",
    description: "Logo Design & Brand Identity",
    avatar: "f18f0.png",
    connection: "Following",
    tags: ["+ 1"],
  },
];

type MenuId =
  | "workspace"
  | "create"
  | "more"
  | "network"
  | "filter"
  | "sort"
  | "tags"
  | "location"
  | null;

function Popover({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`popover ${className}`} role="menu">
      {children}
    </div>
  );
}

function MenuItem({
  children,
  detail,
  active = false,
  danger = false,
  onClick,
}: {
  children: React.ReactNode;
  detail?: string;
  active?: boolean;
  danger?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      className={`menu-item ${active ? "active" : ""} ${danger ? "danger" : ""}`}
      onClick={onClick}
      role="menuitem"
      type="button"
    >
      <span>{children}</span>
      {detail && <small>{detail}</small>}
      {active && <b aria-hidden="true">✓</b>}
    </button>
  );
}

const mainNavigation = [
  ["Contra Top 100", icons.top100],
  ["Home", icons.home],
  ["Dashboard", icons.dashboard],
  ["Co—Agent", asset("82016.png")],
  ["Notifications", icons.notifications],
  ["Messages", icons.messages],
  ["My Profile", icons.profile],
  ["Get Discovered", icons.discovered],
] as const;

function NavItem({
  label,
  icon,
  accent = false,
  trailing,
  onClick,
}: {
  label: string;
  icon: string;
  accent?: boolean;
  trailing?: string;
  onClick?: () => void;
}) {
  return (
    <button className={`nav-item ${accent ? "accent" : ""}`} onClick={onClick} type="button">
      <img alt="" src={icon} />
      <span>{label}</span>
      {trailing === "chevron" ? (
        <img className="nav-trailing-icon" alt="" src={icons.chevronUp} />
      ) : (
        trailing && <small>{trailing}</small>
      )}
    </button>
  );
}

function Sidebar({
  openMenu,
  setOpenMenu,
  notify,
}: {
  openMenu: MenuId;
  setOpenMenu: (menu: MenuId) => void;
  notify: (message: string) => void;
}) {
  const [workOpen, setWorkOpen] = useState(true);

  const choose = (message: string) => {
    setOpenMenu(null);
    notify(message);
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <img alt="" src={icons.contra} />
        <span>contra</span>
        <button aria-label="Collapse sidebar" type="button">
          <img alt="" src={icons.collapse} />
        </button>
      </div>

      <div className="menu-anchor workspace-anchor" data-popover-root>
        <button
          aria-expanded={openMenu === "workspace"}
          className="workspace-switcher"
          onClick={() => setOpenMenu(openMenu === "workspace" ? null : "workspace")}
          type="button"
        >
          <img className="avatar" alt="Alex Smith" src={asset("c49c5.png")} />
          <span>
            <b>Independent workspace</b>
            <small>Alex Smith</small>
          </span>
          <img className="menu-icon" alt="" src={icons.workspaceMenu} />
        </button>
        {openMenu === "workspace" && (
          <Popover className="workspace-popover">
            <div className="menu-heading">Workspaces</div>
            <MenuItem
              active
              detail="Owner"
              onClick={() => choose("Independent workspace selected")}
            >
              Independent workspace
            </MenuItem>
            <MenuItem detail="3 members" onClick={() => choose("Studio workspace selected")}>
              Studio workspace
            </MenuItem>
            <div className="menu-divider" />
            <MenuItem onClick={() => choose("Workspace settings opened")}>
              Workspace settings
            </MenuItem>
            <MenuItem onClick={() => choose("New workspace flow started")}>
              Create workspace
            </MenuItem>
          </Popover>
        )}
      </div>

      <div className="menu-anchor create-anchor" data-popover-root>
        <button
          aria-expanded={openMenu === "create"}
          className="create-button"
          onClick={() => setOpenMenu(openMenu === "create" ? null : "create")}
          type="button"
        >
          <img alt="" src={icons.plus} />
          Create
        </button>
        {openMenu === "create" && (
          <Popover className="create-popover">
            <div className="menu-heading">Create new</div>
            <MenuItem
              detail="Start from a brief"
              onClick={() => choose("New project draft created")}
            >
              Project
            </MenuItem>
            <MenuItem detail="Request payment" onClick={() => choose("New invoice draft created")}>
              Invoice
            </MenuItem>
            <MenuItem
              detail="Share a checkout link"
              onClick={() => choose("Payment link draft created")}
            >
              Payment link
            </MenuItem>
            <MenuItem detail="Sell a service" onClick={() => choose("New product draft created")}>
              Product
            </MenuItem>
          </Popover>
        )}
      </div>

      <div className="sidebar-section">
        <div className="section-label">
          <span>PAYMENTS</span>
          <i />
        </div>
        <NavItem label="Account" icon={icons.account} trailing="$0.00" />
        <NavItem label="Cards" icon={icons.cards} trailing="COMING SOON" />
        <NavItem
          label="Work"
          icon={icons.work}
          onClick={() => setWorkOpen((current) => !current)}
          trailing="chevron"
        />
        <div className={`subnav-group ${workOpen ? "open" : ""}`}>
          {["Projects", "Invoices", "Payment Links", "Products"].map((label) => (
            <button
              className="subnav"
              key={label}
              onClick={() => notify(`${label} opened`)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <nav className="primary-nav">
        {mainNavigation.map(([label, icon], index) => (
          <NavItem
            key={label}
            label={label}
            icon={icon}
            accent={index === 0}
            onClick={() => notify(`${label} opened`)}
            trailing={label === "Get Discovered" ? "90%" : undefined}
          />
        ))}
      </nav>

      <div className="discovery-label section-label">
        <span>DISCOVERY</span>
        <i />
      </div>
    </aside>
  );
}

function Tag({ children }: { children: string }) {
  const className =
    children === "Product Designer"
      ? "product"
      : children === "Motion Designer"
        ? "motion"
        : children === "Social Media Strategist"
          ? "social"
          : children === "3D Designer"
            ? "three-d"
            : "neutral";
  return <span className={`tag ${className}`}>{children}</span>;
}

function ContactRow({
  contact,
  checked,
  onToggle,
}: {
  contact: Contact;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="contact-row">
      <div className="checkbox-cell">
        <input
          aria-label={`Select ${contact.name}`}
          checked={checked}
          onChange={onToggle}
          type="checkbox"
        />
      </div>
      <div className="identity-cell">
        <img className="contact-avatar" alt="" src={asset(contact.avatar)} />
        <span className="identity-copy">
          <b>{contact.name}</b>
          <small>{contact.description}</small>
        </span>
      </div>
      <div className="connection-cell">
        <b>{contact.connection}</b>
        {contact.recommendation && <small>{contact.recommendation}</small>}
      </div>
      <div className="tags-cell">
        {contact.tags.map((tag) => (
          <Tag key={tag}>{tag}</Tag>
        ))}
      </div>
      <div className="location-cell">
        {contact.location && <b>{contact.location}</b>}
        {contact.timezone && <small>{contact.timezone}</small>}
      </div>
    </div>
  );
}

function ContactsPanel({
  openMenu,
  setOpenMenu,
  notify,
}: {
  openMenu: MenuId;
  setOpenMenu: (menu: MenuId) => void;
  notify: (message: string) => void;
}) {
  const [contactList, setContactList] = useState(initialContacts);
  const [activeTab, setActiveTab] = useState("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [connectionFilter, setConnectionFilter] = useState("Any connection");
  const [tagFilter, setTagFilter] = useState("All tags");
  const [locationFilter, setLocationFilter] = useState("All locations");
  const [sort, setSort] = useState("Relevance");
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileTasks, setProfileTasks] = useState([true, true, true, false]);

  const visibleContacts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const filtered = contactList.filter((contact) => {
      const searchable =
        `${contact.name} ${contact.description} ${contact.tags.join(" ")} ${contact.location ?? ""}`.toLowerCase();
      const matchesTab =
        activeTab === "All" ||
        (activeTab === "Collaborators"
          ? contact.connection === "Collaborator"
          : Boolean(contact.recommendation));
      const matchesConnection =
        connectionFilter === "Any connection" || contact.connection === connectionFilter;
      const matchesTag = tagFilter === "All tags" || contact.tags.includes(tagFilter);
      const matchesLocation =
        locationFilter === "All locations" || contact.location?.includes(locationFilter);
      return (
        (!normalized || searchable.includes(normalized)) &&
        matchesTab &&
        matchesConnection &&
        matchesTag &&
        matchesLocation
      );
    });
    return [...filtered].sort((a, b) => {
      if (sort === "Name") return a.name.localeCompare(b.name);
      if (sort === "Location") return (a.location ?? "ZZZ").localeCompare(b.location ?? "ZZZ");
      if (sort === "Recently added") return contactList.indexOf(b) - contactList.indexOf(a);
      return 0;
    });
  }, [activeTab, connectionFilter, contactList, locationFilter, query, sort, tagFilter]);

  const allSelected =
    visibleContacts.length > 0 &&
    visibleContacts.every((contact) => selected.includes(contact.name));
  const toggleAll = () =>
    setSelected(allSelected ? [] : visibleContacts.map((contact) => contact.name));
  const choose = (message: string) => {
    setOpenMenu(null);
    notify(message);
  };
  const addDemoContact = (kind: "collaborator" | "referral") => {
    const isCollaborator = kind === "collaborator";
    const newContact: Contact = {
      name: isCollaborator ? "Jordan Kim" : "Taylor Reed",
      description: isCollaborator ? "Independent Creative Director" : "Referred product strategist",
      avatar: isCollaborator ? "f18f0.png" : "61b7a.png",
      connection: isCollaborator ? "Collaborator" : "Following",
      recommendation: isCollaborator ? undefined : "Recommended you",
      tags: [isCollaborator ? "Brand Designer" : "Product Designer"],
      location: isCollaborator ? "London, UK" : "Austin, USA",
      timezone: isCollaborator ? "GMT +1" : "GMT -5",
    };
    setContactList((current) =>
      current.some((contact) => contact.name === newContact.name)
        ? current
        : [newContact, ...current],
    );
    choose(`${newContact.name} added to your network`);
  };
  const exportContacts = () => {
    const blob = new Blob([JSON.stringify(visibleContacts, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "contra-contacts.json";
    link.click();
    URL.revokeObjectURL(url);
    choose("Contact export downloaded");
  };
  const completedTasks = profileTasks.filter(Boolean).length;
  const profileProgress = Math.round((completedTasks / profileTasks.length) * 100);

  return (
    <main className="contacts-panel">
      <header className="panel-header">
        <div className="top-controls">
          <div className="tabs">
            {["All", "Collaborators", "Referrals"].map((tab) => (
              <button
                className={activeTab === tab ? "active" : ""}
                key={tab}
                onClick={() => setActiveTab(tab)}
                type="button"
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="network-actions">
            <div className="menu-anchor" data-popover-root>
              <button
                aria-expanded={openMenu === "more"}
                className="icon-button more-button"
                aria-label="More actions"
                onClick={() => setOpenMenu(openMenu === "more" ? null : "more")}
                type="button"
              >
                <img alt="" src={icons.more} />
              </button>
              {openMenu === "more" && (
                <Popover className="right-aligned">
                  <MenuItem detail={`${visibleContacts.length} visible`} onClick={exportContacts}>
                    Export contacts
                  </MenuItem>
                  <MenuItem onClick={() => choose("Contact preferences opened")}>
                    Contact preferences
                  </MenuItem>
                  <MenuItem onClick={() => choose("Archived contacts opened")}>
                    View archived
                  </MenuItem>
                </Popover>
              )}
            </div>
            <div className="menu-anchor" data-popover-root>
              <button
                aria-expanded={openMenu === "network"}
                className="build-button"
                onClick={() => setOpenMenu(openMenu === "network" ? null : "network")}
                type="button"
              >
                <img alt="" src={icons.addPerson} />
                <span>Build network</span>
                <img alt="" src={icons.menu} />
              </button>
              {openMenu === "network" && (
                <Popover className="right-aligned network-popover">
                  <div className="menu-heading">Grow your network</div>
                  <MenuItem
                    detail="Add a sample contact"
                    onClick={() => addDemoContact("collaborator")}
                  >
                    Invite collaborator
                  </MenuItem>
                  <MenuItem
                    detail="Add a sample referral"
                    onClick={() => addDemoContact("referral")}
                  >
                    Ask for a referral
                  </MenuItem>
                  <MenuItem
                    detail="Copy a shareable URL"
                    onClick={() => choose("Invite link copied")}
                  >
                    Copy invite link
                  </MenuItem>
                </Popover>
              )}
            </div>
          </div>
        </div>
        <div className="search-controls">
          <label className="search-box">
            <img alt="" src={icons.search} />
            <input
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
              value={query}
            />
          </label>
          <div className="menu-anchor" data-popover-root>
            <button
              aria-expanded={openMenu === "filter"}
              className={`icon-button filter-button ${connectionFilter !== "Any connection" ? "has-filter" : ""}`}
              aria-label="Filter contacts"
              onClick={() => setOpenMenu(openMenu === "filter" ? null : "filter")}
              type="button"
            >
              <img alt="" src={icons.filter} />
            </button>
            {openMenu === "filter" && (
              <Popover className="filter-popover">
                <div className="menu-heading">Connection</div>
                {["Any connection", "Following", "Collaborator"].map((filter) => (
                  <MenuItem
                    active={connectionFilter === filter}
                    key={filter}
                    onClick={() => {
                      setConnectionFilter(filter);
                      setOpenMenu(null);
                    }}
                  >
                    {filter}
                  </MenuItem>
                ))}
              </Popover>
            )}
          </div>
          <div className="menu-anchor sort-anchor" data-popover-root>
            <button
              aria-expanded={openMenu === "sort"}
              className="sort-button"
              onClick={() => setOpenMenu(openMenu === "sort" ? null : "sort")}
              type="button"
            >
              Sort: {sort}
              <img alt="" src={icons.sort} />
            </button>
            {openMenu === "sort" && (
              <Popover className="right-aligned sort-popover">
                <div className="menu-heading">Sort contacts</div>
                {["Relevance", "Recently added", "Name", "Location"].map((option) => (
                  <MenuItem
                    active={sort === option}
                    key={option}
                    onClick={() => {
                      setSort(option);
                      setOpenMenu(null);
                    }}
                  >
                    {option}
                  </MenuItem>
                ))}
              </Popover>
            )}
          </div>
        </div>
      </header>

      <section className="contacts-viewport">
        <div className="contact-list">
          <div className="contact-count">
            <span>
              {visibleContacts.length} {visibleContacts.length === 1 ? "contact" : "contacts"}
            </span>
            {(connectionFilter !== "Any connection" ||
              tagFilter !== "All tags" ||
              locationFilter !== "All locations") && (
              <button
                onClick={() => {
                  setConnectionFilter("Any connection");
                  setTagFilter("All tags");
                  setLocationFilter("All locations");
                }}
                type="button"
              >
                Clear filters
              </button>
            )}
          </div>
          <div className="table-header">
            <div className="checkbox-cell">
              <input
                aria-label="Select all contacts"
                checked={allSelected}
                onChange={toggleAll}
                type="checkbox"
              />
            </div>
            <span>Name</span>
            <span>Connection</span>
            <span className="heading-with-icon menu-anchor" data-popover-root>
              <button
                aria-expanded={openMenu === "tags"}
                onClick={() => setOpenMenu(openMenu === "tags" ? null : "tags")}
                type="button"
              >
                {tagFilter === "All tags" ? "Tags" : tagFilter} <img alt="" src={icons.tagMenu} />
              </button>
              {openMenu === "tags" && (
                <Popover className="header-popover">
                  {[
                    "All tags",
                    "Product Designer",
                    "Motion Designer",
                    "Brand Designer",
                    "3D Designer",
                  ].map((tag) => (
                    <MenuItem
                      active={tagFilter === tag}
                      key={tag}
                      onClick={() => {
                        setTagFilter(tag);
                        setOpenMenu(null);
                      }}
                    >
                      {tag}
                    </MenuItem>
                  ))}
                </Popover>
              )}
            </span>
            <span className="heading-with-icon location-heading menu-anchor" data-popover-root>
              <button
                aria-expanded={openMenu === "location"}
                onClick={() => setOpenMenu(openMenu === "location" ? null : "location")}
                type="button"
              >
                {locationFilter === "All locations" ? "Location" : locationFilter}
                <img alt="" src={icons.pin} />
                <img alt="" src={icons.locationMenu} />
              </button>
              {openMenu === "location" && (
                <Popover className="header-popover right-aligned">
                  {["All locations", "USA", "Canada", "India", "Poland", "Turkey"].map(
                    (location) => (
                      <MenuItem
                        active={locationFilter === location}
                        key={location}
                        onClick={() => {
                          setLocationFilter(location);
                          setOpenMenu(null);
                        }}
                      >
                        {location}
                      </MenuItem>
                    ),
                  )}
                </Popover>
              )}
            </span>
          </div>
          <div className="rows">
            {visibleContacts.map((contact) => (
              <ContactRow
                checked={selected.includes(contact.name)}
                contact={contact}
                key={contact.name}
                onToggle={() =>
                  setSelected((current) =>
                    current.includes(contact.name)
                      ? current.filter((name) => name !== contact.name)
                      : [...current, contact.name],
                  )
                }
              />
            ))}
            {visibleContacts.length === 0 && <div className="empty-state">No contacts found</div>}
          </div>
        </div>
      </section>

      {selected.length > 0 && (
        <div className="selection-bar">
          <b>{selected.length} selected</b>
          <button
            onClick={() => {
              setContactList((current) =>
                current.filter((contact) => !selected.includes(contact.name)),
              );
              notify(`${selected.length} contact${selected.length === 1 ? "" : "s"} archived`);
              setSelected([]);
            }}
            type="button"
          >
            Archive
          </button>
          <button onClick={() => setSelected([])} type="button">
            Clear
          </button>
        </div>
      )}

      <div className={`profile-completion ${profileOpen ? "open" : ""}`}>
        <button
          aria-expanded={profileOpen}
          className="profile-summary"
          onClick={() => setProfileOpen((current) => !current)}
          type="button"
        >
          <span className="progress">
            <img alt="" src={icons.progress} />
            <b>{profileProgress}%</b>
          </span>
          <strong>Complete profile</strong>
          <img className="expand" alt="" src={icons.expand} />
        </button>
        <div className="profile-checklist">
          <p>A complete profile helps collaborators find and trust you.</p>
          {["Add profile photo", "Add your skills", "Add work samples", "Verify your identity"].map(
            (task, index) => (
              <label key={task}>
                <input
                  checked={profileTasks[index]}
                  onChange={() =>
                    setProfileTasks((current) =>
                      current.map((complete, taskIndex) =>
                        taskIndex === index ? !complete : complete,
                      ),
                    )
                  }
                  type="checkbox"
                />
                <span>{task}</span>
              </label>
            ),
          )}
        </div>
      </div>
    </main>
  );
}

function AttributionFooter() {
  return (
    <footer className="attribution">
      <div className="contra-attribution">
        <span>
          <img alt="" src={icons.contraFooter} />
        </span>
        Contra
      </div>
      <div className="mobbin-attribution">
        <span>curated by</span>
        <img alt="" src={icons.mobbin} />
        <b>Mobbin</b>
      </div>
    </footer>
  );
}

export default function App() {
  const [openMenu, setOpenMenu] = useState<MenuId>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest("[data-popover-root]")) setOpenMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  const notify = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2400);
  };

  return (
    <div className="app-shell">
      <div className="workspace">
        <Sidebar notify={notify} openMenu={openMenu} setOpenMenu={setOpenMenu} />
        <ContactsPanel notify={notify} openMenu={openMenu} setOpenMenu={setOpenMenu} />
      </div>
      <AttributionFooter />
      {notice && (
        <div aria-live="polite" className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
