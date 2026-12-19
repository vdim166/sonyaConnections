import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Paper } from '../Paper';
import { Cover } from '../Cover';
import { PaperContent } from '../PaperContent';
import './styles.css';

type BookProps = {
  paperContent: string[];
  setPaperContent: React.Dispatch<React.SetStateAction<string[]>>;
};

type FocusRequest = { page: number; caret: number };

const isWhitespace = (ch: string | undefined) =>
  ch === undefined || /\s/.test(ch);

/** Бинарный поиск: наибольшее n из [0, len], для которого fits(n) === true. */
const largestFitting = (len: number, fits: (n: number) => boolean) => {
  let lo = 0;
  let hi = len;

  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);

    if (fits(mid)) lo = mid;
    else hi = mid - 1;
  }

  return lo;
};

/** Если разрез попал посреди слова — сдвигаем его к началу этого слова. */
const snapToWordStart = (text: string, cut: number) => {
  if (cut <= 0 || cut >= text.length) return cut;
  if (isWhitespace(text[cut - 1]) || isWhitespace(text[cut])) return cut;

  const ws = Math.max(
    text.lastIndexOf(' ', cut - 1),
    text.lastIndexOf('\n', cut - 1),
    text.lastIndexOf('\t', cut - 1),
  );

  // слово длиннее строки — режем как есть
  return ws === -1 ? cut : ws + 1;
};

export const Book = ({ paperContent, setPaperContent }: BookProps) => {
  const [currentPaper, setCurrentPaper] = useState(0);

  const pagesCount = paperContent.length;
  const papersCount = Math.ceil(pagesCount / 2);
  // обложка + листы + задняя обложка
  const itemsCount = papersCount + 2;

  const [scrollTo, setScrollTo] = useState<boolean[]>(() =>
    Array(itemsCount).fill(false),
  );

  const textareas = useRef<(HTMLTextAreaElement | null)[]>([]);
  const mirror = useRef<HTMLTextAreaElement | null>(null);
  const pendingFocus = useRef<FocusRequest | null>(null);

  const calcZIndex = (index: number, defaultIndex: number) => {
    if (currentPaper - 1 === index) return 49;

    if (currentPaper === index) return 50;

    if (currentPaper - 2 === index) return 48;

    return defaultIndex;
  };

  const setContentByIndex = (index: number, value: string) => {
    setPaperContent((prev) => {
      const newState = [...prev];
      newState[index] = value;
      return newState;
    });
  };

  /** Перелистывает книгу вперёд так, чтобы страница page (с 0) была на развороте. */
  const revealPage = (page: number) => {
    const target = Math.floor((page + 1) / 2) + 1;

    setCurrentPaper((prev) => Math.max(prev, target));
    setScrollTo((prev) => prev.map((value, i) => (i < target ? true : value)));
  };

  /**
   * Измерение идёт в скрытом textarea с теми же стилями и размерами,
   * поэтому видимые поля (они в 3D-слоях) мы не трогаем.
   */
  const getFits = (source: HTMLTextAreaElement) => {
    if (!mirror.current) {
      const el = document.createElement('textarea');
      el.setAttribute('aria-hidden', 'true');
      el.tabIndex = -1;
      Object.assign(el.style, {
        position: 'fixed',
        top: '0',
        left: '-99999px',
        visibility: 'hidden',
        pointerEvents: 'none',
        overflow: 'hidden',
        resize: 'none',
        boxSizing: 'border-box',
      });
      document.body.appendChild(el);
      mirror.current = el;
    }

    const m = mirror.current;
    const cs = getComputedStyle(source);

    for (const prop of [
      'fontFamily',
      'fontSize',
      'fontWeight',
      'fontStyle',
      'letterSpacing',
      'wordSpacing',
      'lineHeight',
      'textTransform',
      'textIndent',
      'tabSize',
      'whiteSpace',
      'wordBreak',
      'overflowWrap',
      'paddingTop',
      'paddingRight',
      'paddingBottom',
      'paddingLeft',
    ] as const) {
      m.style[prop] = cs[prop];
    }

    // offsetWidth/Height не зависят от 3D-поворота страницы
    m.style.width = `${source.offsetWidth}px`;
    m.style.height = `${source.offsetHeight}px`;

    return (value: string) => {
      m.value = value;
      return m.scrollHeight <= m.clientHeight;
    };
  };

  /** Позиция курсора, если фокус сейчас в textarea этой страницы. */
  const caretOf = (page: number) => {
    const el = textareas.current[page];
    return el && document.activeElement === el ? el.selectionStart : null;
  };

  /**
   * Перенос текста между страницами.
   * Запускается после каждого изменения текста, до отрисовки (без мигания).
   * За один запуск делает одно действие, а остальное доделывается
   * на следующем рендере (так работает и каскад на несколько страниц).
   */
  useLayoutEffect(() => {
    // 1. Применяем отложенный фокус (после переноса текста)
    if (pendingFocus.current) {
      const { page, caret } = pendingFocus.current;
      pendingFocus.current = null;

      const el = textareas.current[page];

      if (el) {
        const pos = Math.min(caret, el.value.length);
        el.focus({ preventScroll: true });
        el.setSelectionRange(pos, pos);
      }
    }

    // 2. Ищем первую страницу, на которую текст не помещается
    for (let i = 0; i < pagesCount; i++) {
      const el = textareas.current[i];

      // элемент не отрисован — измерять нельзя, иначе потеряем текст
      if (!el || el.offsetHeight === 0) continue;

      const text = paperContent[i];
      const fits = getFits(el);

      if (fits(text)) continue;

      const isLast = i === pagesCount - 1;

      let cut = largestFitting(text.length, (n) => fits(text.slice(0, n)));

      if (!isLast) cut = snapToWordStart(text, cut);

      const head = text.slice(0, cut);
      const tail = text.slice(cut);
      const caret = caretOf(i);
      const nextCaret = isLast ? null : caretOf(i + 1);

      const next = [...paperContent];
      next[i] = head;

      if (isLast) {
        // Последняя страница: больше писать некуда, лишнее обрезаем
        if (caret !== null) {
          pendingFocus.current = { page: i, caret: Math.min(caret, cut) };
        }
      } else {
        const rest = next[i + 1];
        // чтобы перенесённое слово не склеилось с первым словом следующей страницы
        const separator =
          rest && !isWhitespace(tail[tail.length - 1]) && !isWhitespace(rest[0])
            ? ' '
            : '';

        next[i + 1] = tail + separator + rest;

        if (caret !== null) {
          // курсор был в перенесённой части — уходит вместе с текстом
          pendingFocus.current =
            caret > cut
              ? { page: i + 1, caret: caret - cut }
              : { page: i, caret };
        } else if (nextCaret !== null) {
          // пользователь стоит на следующей странице — не сбиваем курсор
          pendingFocus.current = {
            page: i + 1,
            caret: nextCaret + tail.length + separator.length,
          };
        }

        if (pendingFocus.current) revealPage(pendingFocus.current.page);
      }

      // браузер мог прокрутить переполненное поле — возвращаем наверх
      el.scrollTop = 0;

      setPaperContent(next);

      return;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paperContent]);

  useEffect(() => {
    return () => {
      mirror.current?.remove();
      mirror.current = null;
    };
  }, []);

  useEffect(() => {
    if (scrollTo.some(Boolean)) {
      setScrollTo(Array(itemsCount).fill(false));
    }
  }, [scrollTo, itemsCount]);

  // open section
  useEffect(() => {
    setScrollTo((prev) => {
      const newState = [...prev];
      newState[0] = true;
      return newState;
    });

    const timer = setTimeout(() => {
      setCurrentPaper(1);
    }, 500);

    return () => clearTimeout(timer);
  }, []);

  const renderPage = (page: number) => {
    if (page >= pagesCount) return null;

    return (
      <PaperContent
        currentPaper={page + 1}
        allPapers={pagesCount}
        content={paperContent[page]}
        setContent={(value) => setContentByIndex(page, value)}
        textareaRef={(el) => {
          textareas.current[page] = el;
        }}
      />
    );
  };

  return (
    <div className="book">
      <Cover
        zIndex={calcZIndex(0, itemsCount)}
        flippedFn={() => setCurrentPaper(1)}
        flippedBackFn={() => setCurrentPaper(0)}
        scrollTo={scrollTo[0]}
      />

      {Array.from({ length: papersCount }, (_, k) => {
        const paperIndex = k + 1;

        return (
          <Paper
            key={paperIndex}
            frontContent={renderPage(k * 2)}
            backContent={renderPage(k * 2 + 1)}
            scrollTo={scrollTo[paperIndex]}
            zIndex={calcZIndex(paperIndex, itemsCount - paperIndex)}
            flippedFn={() => setCurrentPaper(paperIndex + 1)}
            flippedBackFn={() => setCurrentPaper(paperIndex)}
            shouldHideBackEdge={currentPaper === paperIndex}
          />
        );
      })}

      <Cover
        scrollTo={scrollTo[itemsCount - 1]}
        zIndex={calcZIndex(itemsCount - 1, 1)}
        flippedFn={() => setCurrentPaper(itemsCount)}
        flippedBackFn={() => setCurrentPaper(itemsCount - 1)}
      />
    </div>
  );
};
