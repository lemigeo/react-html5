import { COLORS, FACES, SHAPES, randomLook, type Look } from './dango';
import { DangoPreview } from './Scene';
import { hasWebGL } from './dango';

interface Props {
  look: Look;
  onChange: (look: Look) => void;
}

/** 당고 만들기: 모양, 얼굴, 색깔을 고르면 오른쪽 미리보기가 바뀐다. 고른 모양은 게임에 들어갈 때 서버에 저장된다. */
export function CharacterCreator({ look, onChange }: Props) {
  const set = (patch: Partial<Look>) => onChange({ ...look, ...patch });
  return (
    <fieldset className="creator">
      <legend>내 당고 만들기</legend>
      <div className="creator-body">
        <div className="creator-options">
          <div role="group" aria-label="모양">
            <strong>모양</strong>
            {SHAPES.map((name, i) => (
              <button key={name} type="button" aria-pressed={look.shape === i} onClick={() => set({ shape: i })}>{name}</button>
            ))}
          </div>
          <div role="group" aria-label="얼굴">
            <strong>얼굴</strong>
            {FACES.map((name, i) => (
              <button key={name} type="button" aria-pressed={look.face === i} onClick={() => set({ face: i })}>{name}</button>
            ))}
          </div>
          <div role="group" aria-label="색깔">
            <strong>색깔</strong>
            {COLORS.map((c, i) => (
              <button
                key={c.name}
                type="button"
                className="swatch"
                aria-label={c.name}
                aria-pressed={look.color === i}
                title={c.name}
                style={{ background: c.hex }}
                onClick={() => set({ color: i })}
              />
            ))}
          </div>
          <button type="button" onClick={() => onChange(randomLook())}>아무거나</button>
        </div>
        {hasWebGL() ? (
          <DangoPreview look={look} />
        ) : (
          <p className="dango-preview" aria-label="당고 미리보기">
            {SHAPES[look.shape]} · {FACES[look.face]} · {COLORS[look.color].name}
          </p>
        )}
      </div>
    </fieldset>
  );
}
