/**
 * @format
 */
import { Linking } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';

import DescriptionText from '../src/components/DescriptionText';
import { parseMarkdown } from '../src/utils/markdown';
import { screenText } from '../test-utils/screenHarness';

const text = (...spans: object[]) => ({ type: 'text', spans });
const rule = { type: 'rule' };

test('reads bold, italic and links, also inside each other', () => {
  expect(
    parseMarkdown('**Links:** [the *official* site](https://example.com/a_(b)) _now_'),
  ).toEqual([
    text(
      { text: 'Links:', bold: true },
      { text: ' ' },
      { text: 'the ', url: 'https://example.com/a_(b)' },
      { text: 'official', italic: true, url: 'https://example.com/a_(b)' },
      { text: ' site', url: 'https://example.com/a_(b)' },
      { text: ' ' },
      { text: 'now', italic: true },
    ),
  ]);
});

test('turns dividers into rules and dashes into bullets', () => {
  expect(parseMarkdown('---\nStory.\n\n---\n___\n### Extra\n- one\n* two\n\n---')).toEqual([
    text({ text: 'Story.' }),
    rule,
    text({ text: 'Extra', bold: true }, { text: '\n• one\n• two' }),
  ]);
});

test('leaves stars and underscores that are not formatting alone', () => {
  const plain = 'some_file_name, 2 * 3 * 4, [sic] and https://example.com/a_b_c';

  expect(parseMarkdown(plain)).toEqual([text({ text: plain })]);
});

// Deskripsi bisa diubah siapa saja di MangaDex.
test('does not make a link out of anything but http and https', () => {
  expect(parseMarkdown('[tap me](javascript:alert(1)) [call](tel:123)')).toEqual([
    text({ text: 'tap me call' }),
  ]);
});

test('shows the text without markdown marks and opens a tapped link', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <DescriptionText
        markdown={'A story.\n\n---\n**Links:**\n- [Official](https://example.com)'}
        onPressLink={Linking.openURL}
      />,
    );
  });

  expect(screenText(renderer)).toBe('A story.Links:\n• Official');

  const [link] = renderer.root.findAll(
    (node) => node.props.accessibilityRole === 'link' && typeof node.props.onPress === 'function',
  );
  await ReactTestRenderer.act(async () => {
    link.props.onPress();
  });

  expect(openURL).toHaveBeenCalledWith('https://example.com');
});
