import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { api, json, upload, useAction } from "./api";
import { useApp } from "./context";
import type { Keyword, User } from "./types";
import { Area, Feedback, Field, PageHeading, Select } from "./ui";

export function LoginPage() {
  const { user, setUser, conference } = useApp();
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Browsers can ignore autocomplete="off" on login forms.
  const [emailReady, setEmailReady] = useState(false);
  const [passwordReady, setPasswordReady] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [registrationMessage, setRegistrationMessage] = useState("");
  const action = useAction();
  const navigate = useNavigate();

  function changeMode(next: boolean) {
    if (next === register) return;
    setEmail("");
    setPassword("");
    setEmailReady(false);
    setPasswordReady(false);
    setShowPassword(false);
    setRegistrationMessage("");
    setRegister(next);
  }

  return (
    <div className="container login-layout" id="main">
      <div className="login-intro">
        <span className="eyebrow">YOUR RESEARCH STARTS HERE</span>
        <h1>
          专注研究，
          <br />
          其余交给知会。
        </h1>
        <p>
          从第一份草稿到最终录用，在一个工作空间
          <br className="desktop-only" />
          完成投稿、评审与学术交流。
        </p>
        <div className="login-feature">
          <ShieldCheck size={23} />
          <div>
            <strong>安全的学术工作空间</strong>
            <span>分角色访问，保护论文与评审意见</span>
          </div>
        </div>
        <div className="login-conference">
          {conference?.settings.short_name}
          <span>{conference?.settings.name}</span>
        </div>
      </div>
      <div className="login-card">
        <div className="tabs">
          <button
            type="button"
            className={!register ? "active" : ""}
            disabled={action.busy}
            onClick={() => changeMode(false)}
          >
            登录系统
          </button>
          <button
            type="button"
            className={register ? "active" : ""}
            disabled={action.busy}
            onClick={() => changeMode(true)}
          >
            作者注册
          </button>
        </div>
        <h2>{register ? "开启你的投稿之旅" : "欢迎回来"}</h2>
        <p className="muted">
          {register
            ? "使用邮箱创建账户，系统将发送随机初始密码。"
            : "使用你的邮箱和密码登录工作台。"}
        </p>
        {user && (
          <p className="feedback success">
            当前已登录。<Link to="/work">进入工作台</Link>
          </p>
        )}
        <form
          key={register ? "register" : "login"}
          autoComplete="off"
          onSubmit={async (e) => {
            e.preventDefault();
            if (register) {
              const r = await action.run(() =>
                api<{ message: string }>(
                  "/auth/register",
                  json("POST", { email }),
                ),
              );
              if (r) {
                changeMode(false);
                setRegistrationMessage(r.message);
              }
            } else {
              const result = await action.run(() =>
                api<User>("/auth/login", json("POST", { email, password })),
              );
              if (result) {
                setUser(result);
                navigate("/work");
              }
            }
          }}
        >
          <Field
            label="邮箱地址"
            type="email"
            autoComplete="off"
            placeholder="yourname@university.edu"
            required
            readOnly={!emailReady}
            onFocus={() => setEmailReady(true)}
            onPointerDown={() => setEmailReady(true)}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {!register && (
            <div className="field login-password">
              <label htmlFor="login-password">
                登录密码<b className="required"> *</b>
              </label>
              <div className="login-password-input">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="off"
                  required
                  readOnly={!passwordReady}
                  onFocus={() => setPasswordReady(true)}
                  onPointerDown={() => setPasswordReady(true)}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="icon-button login-password-toggle"
                  aria-controls="login-password"
                  aria-label={showPassword ? "隐藏密码" : "显示密码"}
                  onClick={() => setShowPassword((shown) => !shown)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          )}
          <Feedback error={action.error} message={registrationMessage} />
          <button
            className="button primary full"
            disabled={action.busy || !email.trim() || (!register && !password)}
          >
            {action.busy
              ? "正在处理…"
              : register
                ? "注册并发送初始密码"
                : "登录工作台"}
          </button>
        </form>
        {!register && (
          <div className="demo-accounts">
            <span>课程演示账号 · 点击填入</span>
            <div>
              {[
                ["作者", "author", "Author123!"],
                ["专家一", "expert1", "Expert123!"],
                ["专家二", "expert2", "Expert123!"],
                ["管理员", "admin", "Admin123!"],
              ].map(([label, name, pass]) => (
                <button
                  type="button"
                  className="button compact"
                  key={name}
                  onClick={() => {
                    setEmail(name + "@conference.example.com");
                    setPassword(pass);
                    setShowPassword(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <small>
              仅用于初始化的本地示例数据。注册新账号后，请由管理员在本地演示发件箱查看初始密码。
            </small>
          </div>
        )}
        <p className="login-note">
          <LockKeyhole size={14} />
          密码由服务端加盐散列保存
        </p>
      </div>
    </div>
  );
}

export function KeywordEditor({
  value,
  onChange,
  min = 0,
  max = 30,
}: {
  value: Keyword[];
  onChange: (v: Keyword[]) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="keyword-editor">
      {value.map((k, i) => (
        <div className="keyword-row" key={i}>
          <Field
            label={`中文关键词 ${i + 1}`}
            value={k.zh}
            maxLength={100}
            onChange={(e) =>
              onChange(
                value.map((x, j) =>
                  j === i ? { ...x, zh: e.target.value } : x,
                ),
              )
            }
          />
          <Field
            label={`English keyword ${i + 1}`}
            value={k.en}
            maxLength={100}
            onChange={(e) =>
              onChange(
                value.map((x, j) =>
                  j === i ? { ...x, en: e.target.value } : x,
                ),
              )
            }
          />
          <button
            type="button"
            className="text-button danger-text"
            disabled={value.length <= min}
            onClick={() => onChange(value.filter((_, j) => i !== j))}
          >
            移除
          </button>
        </div>
      ))}
      <button
        type="button"
        className="button compact"
        disabled={value.length >= max}
        onClick={() => onChange([...value, { zh: "", en: "" }])}
      >
        添加关键词
      </button>
    </div>
  );
}

export const profileKeys = [
  "name",
  "gender",
  "education",
  "title",
  "phone",
  "organization",
  "department",
  "address",
  "postal_code",
  "homepage",
  "biography",
  "is_reviewer",
  "keywords",
] as const;
export function profilePayload(user: User) {
  return Object.fromEntries(profileKeys.map((k) => [k, user[k]]));
}
export function ProfileFields({
  value,
  onChange,
  expert = false,
}: {
  value: User;
  onChange: (user: User) => void;
  expert?: boolean;
}) {
  const labels = [
    ["name", "姓名"],
    ["education", "学历"],
    ["title", "职称"],
    ["phone", "联系电话"],
    ["organization", "一级单位"],
    ["department", "二级单位"],
    ["postal_code", "所在地邮编"],
    ["address", "通讯地址"],
    ["homepage", "个人主页"],
  ] as const;
  return (
    <>
      <div className="form-grid">
        {labels.map(([key, label]) => (
          <Field
            key={key}
            label={label}
            value={value[key]}
            required={[
              "name",
              "organization",
              "department",
              "postal_code",
            ].includes(key)}
            type={key === "homepage" ? "url" : key === "phone" ? "tel" : "text"}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
          />
        ))}
        <Select
          label="性别"
          value={value.gender}
          onChange={(e) => onChange({ ...value, gender: e.target.value })}
        >
          <option value="">请选择</option>
          {["男", "女", "其他", "不便透露"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </Select>
      </div>
      <Area
        label="个人简介"
        value={value.biography}
        onChange={(e) => onChange({ ...value, biography: e.target.value })}
      />
      {expert && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={value.is_reviewer}
              onChange={(e) =>
                onChange({ ...value, is_reviewer: e.target.checked })
              }
            />
            加入评审专家库（主题报告专家可自愿选择）
          </label>
          <h3>可评审的中英文领域关键词</h3>
          <KeywordEditor
            value={value.keywords}
            onChange={(keywords) => onChange({ ...value, keywords })}
          />
        </>
      )}
    </>
  );
}

export function ProfilePage() {
  const { user, setUser } = useApp();
  const [value, setValue] = useState<User>(user!);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const action = useAction();
  const passwordAction = useAction();
  return (
    <>
      <PageHeading
        eyebrow="MY PROFILE"
        title="个人资料"
        description="完善你的学术身份，让投稿与交流更顺畅。"
      />
      <div className="public-two-col">
        <form
          className="panel"
          onSubmit={async (e) => {
            e.preventDefault();
            const result = await action.run(
              () =>
                api<User>("/auth/profile", json("PUT", profilePayload(value))),
              "个人资料已保存",
            );
            if (result) {
              setUser(result);
              setValue(result);
            }
          }}
        >
          <div className="panel-heading">
            <h2>基本信息</h2>
            <span className="badge">{user?.email}</span>
          </div>
          <ProfileFields
            value={value}
            onChange={setValue}
            expert={user?.role === "expert"}
          />
          <Feedback {...action} />
          <button className="button primary" disabled={action.busy}>
            保存个人资料
          </button>
        </form>
        <aside>
          <section className="panel">
            <h3>个人照片</h3>
            {value.photo_file_id ? (
              <img
                className="profile-photo"
                src={`/api/files/${value.photo_file_id}`}
                alt="个人照片"
              />
            ) : (
              <span className="avatar large">
                {(value.name || "知").slice(-2)}
              </span>
            )}
            <label className="field">
              <span>PNG / JPG，单个文件 ≤ 10 MiB</span>
              <input
                type="file"
                accept=".png,.jpg,.jpeg"
                disabled={action.busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const result = await action.run(
                    () => upload<User>("/auth/photo", file),
                    "照片已更新",
                  );
                  if (result) {
                    setUser(result);
                    setValue((v) => ({
                      ...v,
                      photo_file_id: result.photo_file_id,
                    }));
                  }
                  e.target.value = "";
                }}
              />
            </label>
          </section>
          <form
            className="panel"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await passwordAction.run(
                () =>
                  api(
                    "/auth/password",
                    json("POST", {
                      old_password: oldPassword,
                      new_password: newPassword,
                    }),
                  ),
                "密码已修改",
              );
              if (r) {
                setOldPassword("");
                setNewPassword("");
              }
            }}
          >
            <h3>修改登录密码</h3>
            <Field
              label="原密码"
              type="password"
              autoComplete="current-password"
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
            />
            <Field
              label="新密码"
              help="至少 8 个字符"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Feedback {...passwordAction} />
            <button className="button" disabled={passwordAction.busy}>
              更新密码
            </button>
          </form>
          <div className="panel tinted">
            <Mail size={22} />
            <h3>资料提示</h3>
            <p>
              投稿前需补全性别、学历、职称、电话、两级单位和邮编。账号邮箱是登录身份，不能在资料页直接修改。
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
