import styles from "./LoginWallpaper.module.css";

export default function LoginWallpaper() {
  return <div className={styles.wallpaper} aria-hidden="true">
    <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <path className={styles.route} d="M-120 730H230Q270 730 270 690V570Q270 530 310 530H710Q750 530 750 490V280Q750 240 790 240H1550" />
      <path className={`${styles.route} ${styles.routeTwo}`} d="M-100 150H430Q470 150 470 190V340Q470 380 510 380H1040Q1080 380 1080 420V780Q1080 820 1120 820H1550" />
      <path className={`${styles.route} ${styles.routeThree}`} d="M-100 860H520Q560 860 560 820V670Q560 630 600 630H1200Q1240 630 1240 590V100Q1240 60 1280 60H1550" />
      <circle cx="270" cy="570" r="5" /><circle cx="750" cy="280" r="5" /><circle cx="470" cy="340" r="5" /><circle cx="1080" cy="780" r="5" /><circle cx="560" cy="670" r="5" /><circle cx="1240" cy="100" r="5" />
    </svg>
  </div>;
}
