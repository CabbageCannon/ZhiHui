import { useEffect, useState } from "react";
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  CalendarDays,
  ClipboardCheck,
  FileText,
  Globe2,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Mic2,
  Settings,
  Shuffle,
  Users,
  UserRound,
} from "lucide-react";
import { api, json, useApi } from "./api";
import { AppContext, useApp } from "./context";
import type { Conference, User } from "./types";
import { Brand, Feedback, Loading } from "./ui";
import { PublicPage } from "./Public";
import { LoginPage, ProfilePage } from "./Profile";
import { Dashboard, PaperDetail, PaperEditor, PaperList } from "./Papers";
import { ReviewsPage } from "./Reviews";
import {
  AllocationPage,
  ExpertsPage,
  MailPage,
  RegistrationList,
} from "./Admin";
import { ContentManager, TopicsManager } from "./ContentManager";

const publicNav = [
  ["/", "首页"],
  ["/call", "会议征文"],
  ["/committee", "专家介绍"],
  ["/talks", "主题报告"],
  ["/schedule", "会议日程"],
  ["/notices", "重要通知"],
];

function PublicLayout() {
  const { conference, user } = useApp();
  return (
    <div className="public-layout">
      <div className="top-strip">
        <div className="container">
          <span>思想在此相遇，研究由此向前。</span>
          <span>
            {conference?.settings.location || "学术会议"} ·{" "}
            {conference?.settings.start_date.slice(0, 4)}
          </span>
        </div>
      </div>
      <header className="public-header">
        <div className="container nav-container">
          <Link to="/" aria-label="知会首页">
            <Brand />
          </Link>
          <nav aria-label="主导航">
            {publicNav.map(([to, text]) => (
              <NavLink key={to} to={to} end>
                {text}
              </NavLink>
            ))}
          </nav>
          <Link
            to={user ? "/work" : "/login"}
            className="button primary compact"
          >
            {user ? "进入工作台" : "登录 / 投稿"}
          </Link>
          <details className="mobile-nav">
            <summary aria-label="打开菜单">
              <Menu size={22} />
            </summary>
            <nav>
              {publicNav.map(([to, text]) => (
                <Link key={to} to={to}>
                  {text}
                </Link>
              ))}
            </nav>
          </details>
        </div>
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="public-footer">
        <div className="container footer-grid">
          <div>
            <Brand small />
            <p>连接每一份探索的价值。</p>
          </div>
          <div>
            <strong>联系组委会</strong>
            <p>{conference?.settings.contact_email}</p>
            <p>{conference?.settings.venue}</p>
          </div>
          <div>
            <strong>{conference?.settings.short_name}</strong>
            <p>学术交流 · 开放协作 · 共同成长</p>
            <small>数据库系统课程项目 · 会议及机构内容均为演示</small>
          </div>
        </div>
      </footer>
    </div>
  );
}

function WorkLayout() {
  const { user, setUser, conference } = useApp();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setMenuOpen(false), [location.pathname]);
  if (!user)
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  const roleName = {
    admin: "会议管理员",
    author: "投稿作者",
    expert: "评审专家",
  }[user.role];
  const links = [
    { to: "/work", label: "工作概览", icon: LayoutDashboard, end: true },
    ...(user.role === "author"
      ? [{ to: "/work/papers", label: "我的论文", icon: FileText }]
      : []),
    ...(user.role === "expert"
      ? [{ to: "/work/reviews", label: "评审工作台", icon: ClipboardCheck }]
      : []),
    ...(user.role === "admin"
      ? [
          { to: "/work/papers", label: "论文管理", icon: FileText },
          { to: "/work/allocation", label: "评审分配", icon: Shuffle },
          { to: "/work/experts", label: "专家管理", icon: Users },
          { to: "/work/content", label: "会议内容", icon: Settings },
          { to: "/work/topics", label: "专题与报告", icon: Mic2 },
          { to: "/work/registrations", label: "参会名单", icon: CalendarDays },
          { to: "/work/mail", label: "邮件发件箱", icon: Mail },
        ]
      : []),
    { to: "/work/profile", label: "个人资料", icon: UserRound },
  ];
  return (
    <div className="workspace">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <Link to="/" className="sidebar-brand">
          <Brand small />
        </Link>
        <div className="sidebar-conference">
          <span className="eyebrow">
            CONFERENCE {conference?.settings.start_date.slice(0, 4)}
          </span>
          <strong>{conference?.settings.short_name}</strong>
          <small>{roleName}工作空间</small>
        </div>
        <nav aria-label="工作台导航">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}>
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link to="/">
            <Globe2 size={18} />
            会议官网
          </Link>
          <button
            onClick={async () => {
              try {
                await api("/auth/logout", json("POST"));
                setUser(null);
                navigate("/login");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <LogOut size={18} />
            退出登录
          </button>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="workspace-header">
          <button
            className="icon-button work-menu"
            aria-label="切换导航"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <Menu size={22} />
          </button>
          <span>
            学术会议管理系统<span className="header-separator">/</span>
            {roleName}
          </span>
          <div className="user-chip">
            <span className="avatar small">
              {(user.name || user.email).slice(0, 1)}
            </span>
            <div>
              <strong>{user.name || "待完善资料"}</strong>
              <small>{roleName}</small>
            </div>
          </div>
        </header>
        <main className="workspace-main" id="main">
          <Feedback error={error} />
          <Outlet />
        </main>
        <footer className="work-footer">知会 · 让每一次学术交流更有序</footer>
      </div>
    </div>
  );
}
function AdminOnly({ children }: { children: React.ReactNode }) {
  const { user } = useApp();
  return user?.role === "admin" ? children : <Navigate to="/work" replace />;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const conference = useApi<Conference>("/public/conference");
  useEffect(() => {
    api<User | null>("/auth/session")
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setReady(true));
  }, []);
  if (!ready) return <Loading />;
  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        conference: conference.data,
        refreshConference: conference.reload,
      }}
    >
      <a className="skip-link" href="#main">
        跳至主要内容
      </a>
      {conference.error && (
        <div className="container">
          <Feedback error={"会议数据加载失败：" + conference.error} />
          <button className="button" onClick={conference.reload}>
            重新加载
          </button>
        </div>
      )}
      <Routes>
        <Route element={<PublicLayout />}>
          {[
            "/",
            "/call",
            "/committee",
            "/talks",
            "/schedule",
            "/notices",
            "/register-attendee",
          ].map((path) => (
            <Route path={path} key={path} element={<PublicPage />} />
          ))}
          <Route path="/login" element={<LoginPage />} />
        </Route>
        <Route path="/work" element={<WorkLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="papers" element={<PaperList />} />
          <Route path="papers/new" element={<PaperEditor />} />
          <Route path="papers/:id" element={<PaperDetail />} />
          <Route path="papers/:id/edit" element={<PaperEditor />} />
          <Route path="reviews" element={<ReviewsPage />} />
          <Route
            path="allocation"
            element={
              <AdminOnly>
                <AllocationPage />
              </AdminOnly>
            }
          />
          <Route
            path="experts"
            element={
              <AdminOnly>
                <ExpertsPage />
              </AdminOnly>
            }
          />
          <Route
            path="content"
            element={
              <AdminOnly>
                <ContentManager />
              </AdminOnly>
            }
          />
          <Route
            path="topics"
            element={
              <AdminOnly>
                <TopicsManager />
              </AdminOnly>
            }
          />
          <Route
            path="registrations"
            element={
              <AdminOnly>
                <RegistrationList />
              </AdminOnly>
            }
          />
          <Route
            path="mail"
            element={
              <AdminOnly>
                <MailPage />
              </AdminOnly>
            }
          />
        </Route>
        <Route
          path="*"
          element={
            <div className="empty">
              <h1>页面不存在</h1>
              <Link className="button" to="/">
                返回首页
              </Link>
            </div>
          }
        />
      </Routes>
    </AppContext.Provider>
  );
}
