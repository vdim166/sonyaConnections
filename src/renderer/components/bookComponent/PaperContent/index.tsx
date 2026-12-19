import { PageCounter } from '../PageCounter';
import './styles.css';

type PaperContentProps = {
  currentPaper: number;
  allPapers: number;
  content: string;
  setContent: (content: string) => void;
  /** Book использует ref, чтобы измерять текст и управлять фокусом */
  textareaRef?: (el: HTMLTextAreaElement | null) => void;
};

export const PaperContent = ({
  currentPaper,
  allPapers,
  content,
  setContent,
  textareaRef,
}: PaperContentProps) => {
  return (
    <div className="paper-content">
      <div className="page-counter-container">
        <PageCounter currentPaper={currentPaper} allPapers={allPapers} />
      </div>

      <div className="paper-content-textarea-container">
        <textarea
          className="paper-content-textarea"
          ref={textareaRef}
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
      </div>
    </div>
  );
};
