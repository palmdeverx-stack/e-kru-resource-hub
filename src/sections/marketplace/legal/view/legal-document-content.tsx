import { Editor } from 'src/components/editor';
import { editorClasses } from 'src/components/editor/classes';

export const legalHeading = {
  fontSize: { xs: '1.125rem', sm: '1.375rem' },
  fontWeight: 700,
  lineHeight: 1.5,
};

export function LegalDocumentContent({ html }: { html: string }) {
  return (
    <Editor
      editable={false}
      value={html}
      sx={{
        minHeight: 0,
        border: 0,
        opacity: '1 !important',
        [`.${editorClasses.toolbar.root}`]: { display: 'none' },
        [`.${editorClasses.content.root}`]: {
          overflow: 'visible',
          bgcolor: 'transparent',
          '& .tiptap.ProseMirror': {
            px: 0,
            fontSize: { xs: 15, sm: 16 },
            lineHeight: 1.8,
            '& h1, & h2': { ...legalHeading, mt: 3, mb: 1 },
            '& h3, & h4, & h5, & h6': { fontSize: '1.0625rem', lineHeight: 1.5, mt: 2, mb: 1 },
            '& p, & li': { lineHeight: 1.8 },
            '& p, & ul, & ol': { mb: 1.5 },
            '& ul, & ol': { pl: 3 },
            '& li > p': { mb: 0 },
            '& > :first-child': { mt: 0 },
            '& > :last-child': { mb: 0 },
            overflowWrap: 'anywhere',
            '& img': { maxWidth: 1, height: 'auto' },
            '& table': {
              width: 1,
              display: 'block',
              overflowX: 'auto',
              whiteSpace: 'nowrap',
            },
          },
        },
      }}
    />
  );
}
