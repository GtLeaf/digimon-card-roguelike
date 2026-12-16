const battleBackgrounds: Record<string, string | undefined> = {
  city: 'chapter-01-dusk-street-v1.webp',
  forest: 'chapter-02-data-wilderness-v1.webp',
  steel: 'chapter-03-steel-corridor-v1.webp',
  abyss: 'chapter-04-dark-rift-v1.webp',
  void: 'chapter-05-final-corruption-v1.webp',
};

export function SceneDecor({
  theme,
  battleBackground = false,
}: {
  theme: string;
  battleBackground?: boolean;
}) {
  const background = battleBackground ? battleBackgrounds[theme] : undefined;
  return (
    <div
      className={`scene-decor ${theme}${background ? ' illustrated-scene' : ''}`}
      aria-hidden="true"
    >
      <div className="scene-moon" />
      <div className="horizon h1" />
      <div className="horizon h2" />
      <div className="scene-grid" />
      <i className="particle p1" />
      <i className="particle p2" />
      <i className="particle p3" />
      <i className="particle p4" />
      {background && (
        <img
          key={background}
          className="scene-background"
          src={`${import.meta.env.BASE_URL}backgrounds/${background}`}
          alt=""
          width={1536}
          height={1024}
          decoding="async"
          draggable={false}
          onError={(event) => {
            // 保留底层剪影，图片加载失败时仍有完整战场。
            event.currentTarget.hidden = true;
          }}
        />
      )}
    </div>
  );
}
