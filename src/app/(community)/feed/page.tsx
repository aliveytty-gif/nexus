import Link from "next/link";
import { MessageSquare, ArrowUpRight, Orbit, Sparkles, Music2, UsersRound, Map, MessagesSquare } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { displayName, pageNumber } from "@/lib/format";
import { getProfileById } from "@/features/profiles/data";
import { getPosts, POSTS_PER_PAGE } from "@/features/posts/data";
import { PostComposer } from "@/features/posts/post-composer";
import { PostCard } from "@/features/posts/post-card";
import { Pagination } from "@/components/ui/pagination";
import { Notice } from "@/components/ui/notice";
export const metadata = { title: "Лента" };
export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; published?: string; error?: string }>;
}) {
  const user = await requireUser("/feed");
  const params = await searchParams;
  const page = pageNumber(params.page);
  const [profile, result] = await Promise.all([
    getProfileById(user.id),
    getPosts(page),
  ]);
  if (!profile) throw new Error("Не удалось найти профиль.");
  return (
    <>
      <section className="pulse-hero" aria-labelledby="pulse-title">
        <div className="pulse-orbits" aria-hidden="true"><i /><i /><i /><span>N</span></div>
        <div className="pulse-intro">
          <span className="pulse-kicker"><Orbit size={16} /> NEXUS / PULSE</span>
          <h1 id="pulse-title">Студенческая лента<span>Твой мир на связи.</span></h1>
          <p>Привет, {displayName(profile)}. Открой для себя новое в своём колледже.</p>
          <div className="pulse-hero-actions"><a className="button button-primary" href="#post-content">Создать публикацию <ArrowUpRight size={17} /></a><Link className="button button-secondary" href="/people">Найти людей</Link></div>
        </div>
      </section>
      <nav className="pulse-shortcuts" aria-label="Быстрый доступ">
        {([{href:"/messages", label:"Сообщения", note:"На связи", icon:MessagesSquare},{href:"/communities",label:"Сообщества",note:"Найди своих",icon:UsersRound},{href:"/music",label:"Музыка",note:"Твой ритм",icon:Music2},{href:"/map",label:"Карта",note:"Открой колледж",icon:Map},{href:"/ai",label:"NEXUS AI",note:"Спроси что угодно",icon:Sparkles}]).map(({href,label,note,icon:Icon})=><Link className="pulse-shortcut" key={href} href={href}><span className="pulse-shortcut-icon"><Icon size={22} /></span><strong>{label}</strong><small>{note}</small></Link>)}
      </nav>
      <div className="feed-layout pulse-feed">
        <div className="stack">
          {params.error === "logout_failed" && (
            <Notice tone="error">
              Не удалось выйти из аккаунта. Проверьте соединение и повторите
              выход.
            </Notice>
          )}
          {Boolean(params.published) && (
            <Notice tone="success">Публикация добавлена в ленту.</Notice>
          )}
          <PostComposer
            key={`${page}-${params.published ?? "initial"}`}
            name={displayName(profile)}
            avatarUrl={profile.avatar_url}
          />
          <div className="section-label pulse-section">
            <h2>Публикации сообщества</h2>
            <span>Сначала новые</span>
          </div>
          {result.posts.length ? (
            result.posts.map((post) => <PostCard key={post.id} post={post} />)
          ) : (
            <div className="card empty-state">
              <div className="empty-icon">
                <MessageSquare size={26} />
              </div>
              <h2>
                {page === 1 ? "Начни первый разговор" : "Здесь пока пусто"}
              </h2>
              <p>
                {page === 1
                  ? "Поздоровайся, расскажи о себе или предложи идею. Твоя публикация появится здесь."
                  : "На этой странице ещё нет публикаций."}
              </p>
              {page > 1 && (
                <Link href="/feed" className="button button-secondary">
                  В начало ленты
                </Link>
              )}
            </div>
          )}
          <Pagination
            page={page}
            total={result.count}
            perPage={POSTS_PER_PAGE}
            href="/feed"
          />
        </div>
        <aside className="feed-side">
          <section className="card welcome-card pulse-profile">
            <p className="eyebrow" style={{ marginBottom: 14 }}>
              Твой NEXUS
            </p>
            <div className="pulse-profile-orbit" aria-hidden="true"><Orbit size={30} /></div><h2>Твоя орбита</h2>
            <p>
              Добавь специальность, группу и интересы — так другим будет проще
              узнать тебя.
            </p>
            <Link href="/profile/edit" className="text-link small">
              Настроить профиль{" "}
              <ArrowUpRight size={15} style={{ display: "inline" }} />
            </Link>
          </section>
          <section className="card pulse-interests">
            <h2>Созвездие интересов</h2>
            {profile.interests.length ? (
              <div className="tags">
                {profile.interests.map((interest) => (
                  <span className="tag" key={interest.id}><span aria-hidden="true">✦</span> 
                    #{interest.name}
                  </span>
                ))}
              </div>
            ) : (
              <p>Пока не выбраны. Что тебе близко?</p>
            )}
            <Link
              href="/profile/edit"
              className="text-link small"
              style={{ display: "block", marginTop: 17 }}
            >
              Изменить интересы
            </Link>
          </section>
          <section className="card pulse-count"><span className="pulse-kicker">АРХИВ ЛЕНТЫ</span><strong>{result.count ?? 0}</strong><span>публикаций сообщества</span></section><p className="small muted" style={{ padding: "0 6px" }}>
            За каждым постом — человек.
            <br />
            Общайся с уважением.
          </p>
        </aside>
      </div>
    </>
  );
}
