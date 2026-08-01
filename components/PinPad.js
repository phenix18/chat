'use client';

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'delete'];

export default function PinPad({ value, onChange, length = 6, error, disabled }) {
  function pressDigit(d) {
    if (disabled) return;
    if (value.length >= length) return;
    onChange(value + d);
  }
  function pressDelete() {
    if (disabled) return;
    onChange(value.slice(0, -1));
  }

  return (
    <>
      <div className="pin-dots">
        {Array.from({ length }).map((_, i) => (
          <div
            key={i}
            className={`pin-dot ${i < value.length ? 'filled' : ''} ${error ? 'error' : ''}`}
          />
        ))}
      </div>
      <div className="pin-pad">
        {DIGITS.map((d, i) => {
          if (d === '') return <button key={i} className="pin-key" style={{ visibility: 'hidden' }} disabled />;
          if (d === 'delete') {
            return (
              <button key={i} className="pin-key delete" onClick={pressDelete} disabled={disabled} type="button">
                Effacer
              </button>
            );
          }
          return (
            <button key={i} className="pin-key" onClick={() => pressDigit(d)} disabled={disabled} type="button">
              {d}
            </button>
          );
        })}
      </div>
    </>
  );
}
