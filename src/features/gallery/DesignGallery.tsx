import { Eye, EyeOff, House, ListTree, Redo2, Search, Undo2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import {
  Breadcrumb,
  Button,
  IconButton,
  Modal,
  PartlyIcon,
  Popover,
  SearchField,
  Sheet,
  showToast,
  Slider,
  Stepper,
  SYSTEM_ICON_NAMES,
  SystemIcon,
  TabPanel,
  Tabs,
  Tree,
  type TreeRow,
} from '@/design-system';
import styles from './DesignGallery.module.css';

const COLOURS = [
  'canvas',
  'surface-1',
  'surface-2',
  'surface-3',
  'border',
  'border-strong',
  'text',
  'text-muted',
  'text-subtle',
  'accent',
  'selection',
  'focus',
  'danger',
  'success',
];
const SPACES = ['1', '2', '3', '4', '5', '6', '8', '10'];
const TYPE_SIZES = ['xs', 'sm', 'md', 'lg', 'xl', '2xl'];
const RADII = ['sm', 'md', 'lg', 'pill'];

const TABS = [
  'Description',
  'Isolate',
  'Parts',
  'Surfaces',
  'Landmarks',
  'Slices',
  'Models',
  'Sutures',
  'Craniometrics',
  'Treatments',
  'Conditions',
  'Exercises',
  'Stretches',
].map((label) => ({ id: label.toLowerCase(), label }));

const TREE: { id: string; label: string; parent?: string }[] = [
  { id: 'skeletal', label: 'Skeletal System' },
  { id: 'axial', label: 'Axial Skeleton', parent: 'skeletal' },
  { id: 'skull', label: 'Bones of Head', parent: 'axial' },
  { id: 'vertebral', label: 'Vertebral Column', parent: 'axial' },
  { id: 'appendicular', label: 'Appendicular Skeleton', parent: 'skeletal' },
  { id: 'upper', label: 'Upper Limb (Left)', parent: 'appendicular' },
  { id: 'lower', label: 'Lower Limb (Left)', parent: 'appendicular' },
  { id: 'muscular', label: 'Muscular System' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <h2 className={styles.heading}>{title}</h2>
      {children}
    </section>
  );
}

/** Every token and component of the design system on one page. */
export function DesignGallery() {
  const [tab, setTab] = useState('description');
  const [query, setQuery] = useState('');
  const [opacity, setOpacity] = useState(60);
  const [depth, setDepth] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [sheetSize, setSheetSize] = useState<'compact' | 'expanded'>('compact');
  const [selected, setSelected] = useState('axial');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    skeletal: true,
    axial: true,
  });
  const [hidden, setHidden] = useState<Record<string, boolean>>({});

  const rows: TreeRow[] = [];
  const visit = (parent: string | undefined, level: number): void => {
    for (const item of TREE.filter((entry) => entry.parent === parent)) {
      const hasChildren = TREE.some((entry) => entry.parent === item.id);
      const open = expanded[item.id] === true;
      rows.push({
        id: item.id,
        label: item.label,
        depth: level,
        hasChildren,
        expanded: open,
        muted: hidden[item.id] === true || item.id === 'muscular',
        hint: item.id === 'muscular' ? 'Planned' : undefined,
      });
      if (hasChildren && open) visit(item.id, level + 1);
    }
  };
  visit(undefined, 0);

  return (
    <div className={styles.page}>
      <p className={styles.lead}>
        Tokens and core components. Everything in the app is built from what is shown here.
      </p>

      <Section title="Colour">
        <ul className={styles.swatches}>
          {COLOURS.map((name) => (
            <li key={name} className={styles.swatch}>
              <span className={styles.chip} style={{ background: `var(--color-${name})` }} />
              <code>--color-{name}</code>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type, spacing, radius">
        <div className={styles.columns}>
          <ul className={styles.stack}>
            {TYPE_SIZES.map((size) => (
              <li key={size} style={{ fontSize: `var(--text-${size})` }}>
                Femur · os femoris <code>--text-{size}</code>
              </li>
            ))}
          </ul>
          <ul className={styles.stack}>
            {SPACES.map((space) => (
              <li key={space} className={styles.spaceRow}>
                <span className={styles.spaceBar} style={{ width: `var(--space-${space})` }} />
                <code>--space-{space}</code>
              </li>
            ))}
          </ul>
          <ul className={styles.stack}>
            {RADII.map((radius) => (
              <li key={radius} className={styles.spaceRow}>
                <span
                  className={styles.radiusBox}
                  style={{ borderRadius: `var(--radius-${radius})` }}
                />
                <code>--radius-{radius}</code>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section title="Buttons">
        <div className={styles.row}>
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button pressed>Pressed</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm" iconStart={<EyeOff />}>
            Small with icon
          </Button>
        </div>
        <div className={styles.row}>
          <IconButton label="Home" icon={<House />} showLabel />
          <IconButton label="Undo" icon={<Undo2 />} showLabel />
          <IconButton label="Redo" icon={<Redo2 />} showLabel disabled />
          <IconButton label="Search" icon={<Search />} />
          <IconButton label="Anatomy tree" icon={<ListTree />} pressed />
        </div>
      </Section>

      <Section title="System icons">
        <div className={styles.row}>
          {SYSTEM_ICON_NAMES.map((name, index) => (
            <IconButton
              key={name}
              label={name.charAt(0).toUpperCase() + name.slice(1)}
              caption={index === 0 ? 'Bone' : 'Off'}
              icon={<SystemIcon name={name} />}
              size="lg"
              showLabel
              pressed={index === 0}
              // A dot, and a sign of the caller's choice in its place.
              {...(index === 0 ? { badge: 'some structures are hidden' } : {})}
              {...(index === 1 ? { badge: 'shown in part', badgeIcon: <PartlyIcon /> } : {})}
            />
          ))}
        </div>
      </Section>

      <Section title="Tabs with visible overflow">
        <div className={styles.narrow}>
          <Tabs label="Example tabs" tabs={TABS} value={tab} onValueChange={setTab}>
            {TABS.map((item) => (
              <TabPanel key={item.id} id={item.id} className={styles.panel}>
                Content of the {item.label} tab.
              </TabPanel>
            ))}
          </Tabs>
        </div>
      </Section>

      <Section title="Breadcrumb">
        <Breadcrumb
          label="Example path"
          items={[
            { id: 'a', label: 'Skeletal System' },
            { id: 'b', label: 'Appendicular' },
            { id: 'c', label: 'Lower Limb' },
            { id: 'd', label: 'Femur' },
          ]}
          onSelect={(id) => {
            showToast({ title: `Breadcrumb level ${id}` });
          }}
        />
      </Section>

      <Section title="Search field and tree">
        <div className={styles.narrow}>
          <SearchField
            label="Search the example tree"
            value={query}
            onChange={setQuery}
            placeholder="Search"
          />
          <Tree
            label="Example tree"
            rows={rows.filter((row) => row.label.toLowerCase().includes(query.toLowerCase()))}
            selectedId={selected}
            onSelect={setSelected}
            onToggle={(id, open) => {
              setExpanded((previous) => ({ ...previous, [id]: open }));
            }}
            renderActions={(row) => (
              <IconButton
                tabIndex={-1}
                label={hidden[row.id] ? `Show ${row.label}` : `Hide ${row.label}`}
                icon={hidden[row.id] ? <EyeOff /> : <Eye />}
                onClick={() => {
                  setHidden((previous) => ({ ...previous, [row.id]: !previous[row.id] }));
                }}
              />
            )}
          />
        </div>
      </Section>

      <Section title="Slider and stepper">
        <div className={styles.row}>
          <Slider
            label="Opacity"
            value={opacity}
            min={0}
            max={100}
            step={5}
            onValueChange={setOpacity}
            format={(value) => `${value}%`}
          />
          <Stepper
            label="Layer depth"
            value={depth}
            min={0}
            max={4}
            onChange={setDepth}
            decreaseLabel="Show fewer layers"
            increaseLabel="Show more layers"
            format={(value) => `Layer ${value}`}
          />
          {/* Round, upright, the value written elsewhere: the layer control of a system. */}
          <Stepper
            label="Layer depth, round"
            value={depth}
            min={0}
            max={4}
            onChange={setDepth}
            decreaseLabel="One layer fewer"
            increaseLabel="One layer more"
            format={(value) => `Layer ${value}`}
            orientation="vertical"
            appearance="round"
            valueHidden
          />
        </div>
      </Section>

      <Section title="Popover, modal, toast">
        <div className={styles.row}>
          <Popover label="Alternative names" trigger={<Button>Open popover</Button>}>
            <p>Thigh bone</p>
          </Popover>
          <Button
            onClick={() => {
              setModalOpen(true);
            }}
          >
            Open modal
          </Button>
          <Button
            onClick={() => {
              showToast({
                title: 'Saved',
                description: 'This is a toast message.',
                tone: 'success',
              });
            }}
          >
            Show toast
          </Button>
        </div>
        <Modal
          open={modalOpen}
          onOpenChange={setModalOpen}
          title="Example dialog"
          description="Focus stays inside until the dialog closes."
          footer={
            <Button
              variant="primary"
              onClick={() => {
                setModalOpen(false);
              }}
            >
              Done
            </Button>
          }
        />
      </Section>

      <Section title="Sheet">
        <div className={styles.sheetStage}>
          <Sheet
            title="Femur (Left)"
            subtitle="Femur"
            placement="bottom"
            size={sheetSize}
            onSizeChange={setSheetSize}
            onClose={() => {
              showToast({ title: 'Close pressed' });
            }}
          >
            <p className={styles.panel}>The sheet holds the tabs of the selected structure.</p>
          </Sheet>
        </div>
      </Section>
    </div>
  );
}
