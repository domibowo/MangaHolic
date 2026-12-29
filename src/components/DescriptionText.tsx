import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { parseMarkdown, type Span } from '../utils/markdown';

interface DescriptionTextProps {
  markdown: string;
  onPressLink: (url: string) => void;
  className?: string;
}

function spanClassName({ bold, italic, url }: Span) {
  return [
    bold ? 'font-sans-semibold text-ink' : '',
    italic ? 'italic' : '',
    url ? 'text-ink underline' : '',
  ].join(' ');
}

/** Deskripsi manga: tebal, miring, link, daftar dan garis pemisah. */
export default function DescriptionText({ markdown, onPressLink, className }: DescriptionTextProps) {
  const blocks = useMemo(() => parseMarkdown(markdown), [markdown]);

  return (
    <View className={className}>
      {blocks.map((block, blockIndex) =>
        block.type === 'rule' ? (
          <View key={blockIndex} className="my-md border-t border-hairline" />
        ) : (
          <Text key={blockIndex} className="font-sans text-body-md text-ink-secondary">
            {block.spans.map((span, index) => {
              const { url } = span;
              return (
                <Text
                  key={index}
                  accessibilityRole={url ? 'link' : undefined}
                  onPress={url ? () => onPressLink(url) : undefined}
                  className={spanClassName(span)}>
                  {span.text}
                </Text>
              );
            })}
          </Text>
        ),
      )}
    </View>
  );
}
