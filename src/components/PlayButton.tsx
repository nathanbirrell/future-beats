import { useLean } from "./useLean";
import type { Status } from "@/station/useLivePlayer";
import styles from "./PlayButton.module.css";

// Hand-drawn shapes, each with a viewBox that centres it on the disc
const PLAY = {
  viewBox: "-0.4 -0.6 70 70",
  paths: [
    "M27.018 27.432c.45 3.63 3.095 18.468 4.163 22.893.205.847.468 1.162.52 1.108 5.404-5.671 7.09-10.085 9.612-15.176.252-.508 2.179-4.806 1.85-5.26-1.733-2.398-13.64-13.573-16.938-13.573-.967-.25.67 9.014.793 10.008z",
  ],
};

const PAUSE = {
  viewBox: "-2.4 -2 70 70",
  paths: [
    "M34.144 16.617c-.205-.105.277 2.713.317 3.656.094 2.252.194 4.525.264 6.78.163 5.24.33 10.448.616 15.658.004.074.407 6.24.44 6.287.404.565 3.417.123 4.05.123.816 0 3.378.079 3.963-.74.044-.061 0-.52 0-.616 0-.963-.463-2.195-.528-3.205-.213-3.27 0-6.7 0-9.986 0-2.171 1.011-16.46.088-17.752-.06-.082-1.863.132-1.937.123-.914-.107-1.817-.295-2.73-.37-1.232-.101-3.417-.484-4.543.042z",
    "M21.462 18.973c.127.718.777 9.51 1.063 11.501.81 5.638 1.672 11.85 1.672 17.455v.237c.37.367 2.63.594 3.181.594.536 0 2.314.237 2.79 0 1.79-.89.77-3.99.597-6.056-.47-5.597-.597-11.214-.597-16.821 0-.391.685-8.292.597-8.38-.122-.082-9.632-.375-9.303 1.47z",
  ],
};

type Props = {
  status: Status;
  disabled?: boolean;
  onClick: () => void;
};

export const PlayButton = ({ status, disabled, onClick }: Props) => {
  const tunedIn = status === "live" || status === "tuning";
  const icon = tunedIn ? PAUSE : PLAY;
  const label = tunedIn ? "Stop listening" : "Tune in";
  const button = useLean(!disabled);

  return (
    <button
      ref={button}
      type="button"
      className={`${styles.button} relative my-4 h-16 w-16 rounded-full transition-transform enabled:hover:scale-105 enabled:active:scale-95 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white`}
      data-status={status}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
    >
      <span aria-hidden className={`absolute inset-1 ${styles.lean}`}>
        {[0, 1, 2].map((lobe) => (
          <span key={lobe} className={styles.lobe}>
            <span className={styles.hover}>
              <span className={styles.live}>
                <span className={styles.shape} />
              </span>
            </span>
          </span>
        ))}
        <svg
          viewBox={icon.viewBox}
          className={`absolute inset-0 h-full w-full fill-neutral-900 ${styles.icon}`}
        >
          {icon.paths.map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
      </span>
    </button>
  );
};
