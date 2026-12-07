import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render';
import { PointMap } from './PointMap';

// Leaflet needs real layout; these tests are about the full-screen layer around it, so a stand-in map records
// the element it was given and the calls the component makes.
const leaflet = vi.hoisted(() => {
  const state: { element?: HTMLElement; invalidated: number } = { invalidated: 0 };
  const map = {
    attributionControl: { setPrefix: () => undefined },
    remove: () => undefined,
    invalidateSize: () => {
      state.invalidated += 1;
    },
    fitBounds: () => undefined,
    getBounds: () => ({ contains: () => true }),
    panTo: () => undefined,
  };
  const group = {
    addTo: () => group,
    clearLayers: () => undefined,
  };
  return { state, map, group };
});

vi.mock('leaflet', () => ({
  map: (element: HTMLElement) => {
    leaflet.state.element = element;
    return leaflet.map;
  },
  tileLayer: () => ({ addTo: () => undefined }),
  layerGroup: () => leaflet.group,
  latLngBounds: () => undefined,
}));

function renderMap() {
  renderWithProviders(
    <PointMap label="Clock-in positions" points={[]} className="h-(--container-qr)">
      <p>Legend</p>
    </PointMap>,
  );
  return screen.getByRole('region', { name: 'Clock-in positions' });
}

async function mapElement(): Promise<HTMLElement> {
  await waitFor(() => expect(leaflet.state.element).toBeDefined());
  return leaflet.state.element!;
}

/** Stands in for a browser that lets the page go full screen, as desktop browsers do. */
function grantFullScreen() {
  let current: Element | null = null;
  const change = () => document.dispatchEvent(new Event('fullscreenchange'));
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => current });
  const request = vi.fn(() => {
    current = document.documentElement;
    change();
    return Promise.resolve();
  });
  const exit = vi.fn(() => {
    current = null;
    change();
    return Promise.resolve();
  });
  document.documentElement.requestFullscreen = request;
  document.exitFullscreen = exit;
  /** The browser leaving full screen by itself, as it does on Escape. */
  const leaveByBrowser = () => {
    current = null;
    change();
  };
  return { request, exit, leaveByBrowser };
}

afterEach(() => {
  leaflet.state.element = undefined;
  Reflect.deleteProperty(document, 'fullscreenEnabled');
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
  Reflect.deleteProperty(document, 'exitFullscreen');
});

describe('PointMap full screen', () => {
  it('moves the live map into a layer that fills the window and back, with its overlays', async () => {
    const user = userEvent.setup();
    const region = renderMap();
    const element = await mapElement();
    expect(region).toContainElement(element);
    expect(within(region).getByText('Legend')).toBeInTheDocument();

    await user.click(within(region).getByRole('button', { name: 'Full screen' }));

    const layer = screen.getByRole('dialog', { name: 'Clock-in positions' });
    expect(layer).toContainElement(element);
    expect(within(layer).getByText('Legend')).toBeInTheDocument();
    expect(within(region).queryByText('Legend')).not.toBeInTheDocument();

    await user.click(within(layer).getByRole('button', { name: 'Exit full screen' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(region).toContainElement(element);
    expect(within(region).getByText('Legend')).toBeInTheDocument();
  });

  it('fills the window without asking the browser where pages cannot go full screen, and Escape leaves', async () => {
    const user = userEvent.setup();
    const region = renderMap();
    const element = await mapElement();
    const toggle = within(region).getByRole('button', { name: 'Full screen' });

    await user.click(toggle);
    expect(screen.getByRole('dialog', { name: 'Clock-in positions' })).toContainElement(element);

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(region).toContainElement(element);
    expect(toggle).toHaveFocus();
  });

  it('asks the browser for full screen where it can and leaves it with the exit button', async () => {
    const user = userEvent.setup();
    const browser = grantFullScreen();
    const region = renderMap();
    await mapElement();

    await user.click(within(region).getByRole('button', { name: 'Full screen' }));
    expect(browser.request).toHaveBeenCalledTimes(1);
    expect(document.fullscreenElement).toBe(document.documentElement);

    await user.click(screen.getByRole('button', { name: 'Exit full screen' }));
    expect(browser.exit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes the layer when the browser leaves full screen by itself', async () => {
    const user = userEvent.setup();
    const browser = grantFullScreen();
    const region = renderMap();
    const element = await mapElement();

    await user.click(within(region).getByRole('button', { name: 'Full screen' }));
    expect(screen.getByRole('dialog')).toContainElement(element);

    browser.leaveByBrowser();

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(region).toContainElement(element);
    // The browser already left: the map does not ask it to leave a second time.
    expect(browser.exit).not.toHaveBeenCalled();
  });

  it('leaves a full screen it did not enter alone', async () => {
    const user = userEvent.setup();
    const browser = grantFullScreen();
    await document.documentElement.requestFullscreen();
    browser.request.mockClear();
    const region = renderMap();
    await mapElement();

    await user.click(within(region).getByRole('button', { name: 'Full screen' }));
    expect(browser.request).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Exit full screen' }));
    expect(browser.exit).not.toHaveBeenCalled();
    expect(document.fullscreenElement).toBe(document.documentElement);
  });
});
