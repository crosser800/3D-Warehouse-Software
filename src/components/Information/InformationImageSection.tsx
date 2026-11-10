import Icon from "../Sidebar/Icon";
import styles from "../Sidebar/Information.module.css";

export default function InformationImageSection({ imageUrl, productName, uploadedImage, onUpload, onDelete }: {
  imageUrl?: string | null;
  productName: string;
  uploadedImage: string | null;
  onUpload: (file?: File) => void;
  onDelete: () => void;
}) {
  const displayedImage = uploadedImage || imageUrl || "";
  return (
    <section className={styles.images}>
      <div className={styles.imageStage}>
        <button className={styles.previous} aria-label="Previous image"><Icon name="chevronLeft" size={30} /></button>
        <div className={styles.preview}>
          {displayedImage ? <img src={displayedImage} alt={productName} /> : (
            <div className={styles.placeholder}><span><Icon name="image" size={72} /></span><small>No product image</small></div>
          )}
        </div>
        <button className={styles.next} aria-label="Next image"><Icon name="chevronRight" size={30} /></button>
      </div>
      <div className={styles.thumbnail}>
        {displayedImage ? <img src={displayedImage} alt="Thumbnail" /> : <span><Icon name="image" size={30} /></span>}
      </div>
      <div className={styles.imageActions}>
        <label>Upload IMG<input type="file" accept="image/*" onChange={(event) => onUpload(event.target.files?.[0])} /></label>
        <button onClick={onDelete} disabled={!uploadedImage}>Delete IMG</button>
      </div>
    </section>
  );
}
