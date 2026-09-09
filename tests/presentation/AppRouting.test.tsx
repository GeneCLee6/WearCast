import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../../src/App';
import { useFavoriteCitiesStore } from '../../src/application/stores/useFavoriteCitiesStore';
import { useWeatherStore } from '../../src/application/stores/useWeatherStore';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';
import { strings } from '../../src/presentation/strings';

/**
 * 路由與整頁版面的測試（PRD.md 第 7 節 v1.2：城市可分享的深層連結；DESIGN.md 3.0：響應式版面）。
 *
 * 驗證兩件「當初用 useState 切換畫面做不到」的事：直接以網址進入某個城市、
 * 以及點城市後網址會變（可複製分享／加書籤）。
 *
 * 注意：jsdom 不套用 media query，因此側欄與主內容區永遠同時存在於 DOM 中
 * ——這正是寬螢幕的行為；窄螢幕的「二選一顯示」是由 CSS 依 data-view 控制，
 * 這裡改為驗證 data-view 屬性有正確反映目前的畫面狀態。
 */

const hsinchu = DEFAULT_FAVORITE_CITIES[0];
const melbourne = DEFAULT_FAVORITE_CITIES[1];
const viewLabel = (city: { nameEn: string }) => strings.cityList.viewCityLabel(city.nameEn);

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('App 路由', () => {
  beforeEach(() => {
    useFavoriteCitiesStore.setState({ cities: DEFAULT_FAVORITE_CITIES });
    useWeatherStore.setState({ entries: {}, fetchWeather: async () => {} });
  });

  it('根路徑顯示城市清單頁', async () => {
    renderAt('/');
    expect(await screen.findByRole('button', { name: viewLabel(hsinchu) })).toBeInTheDocument();
  });

  it('直接以 /city/<id> 進入即可看到該城市的詳細頁（深層連結）', async () => {
    const { container } = renderAt(`/city/${encodeURIComponent(melbourne.id)}`);

    expect(await screen.findByText(strings.detail.back)).toBeInTheDocument();
    // 詳細頁標題（h2）明確指向該城市。
    // 改版後側欄也有一個 h2（Saved cities），因此必須連名稱一起指定，不能只用 level。
    expect(screen.getByRole('heading', { level: 2, name: melbourne.nameEn })).toBeInTheDocument();
    expect(container.querySelector('.app')).toHaveAttribute('data-view', 'detail');
  });

  it('寬螢幕版面下，城市清單側欄與詳細內容同時存在（DESIGN.md 3.0）', async () => {
    const { container } = renderAt(`/city/${encodeURIComponent(melbourne.id)}`);

    await screen.findByText(strings.detail.back);
    expect(container.querySelector('.app__sidebar')).toBeInTheDocument();
    expect(container.querySelector('.app__main')).toBeInTheDocument();
    // 側欄中該城市的卡片會被標記為目前選取
    expect(screen.getByRole('button', { name: viewLabel(melbourne) })).toHaveAttribute('aria-current', 'page');
  });

  it('尚未選擇城市時，主內容區顯示引導文字而不是空白', async () => {
    const { container } = renderAt('/');

    expect(await screen.findByText(strings.detail.emptyTitle)).toBeInTheDocument();
    expect(container.querySelector('.app')).toHaveAttribute('data-view', 'list');
  });

  it('點擊城市卡片後會導向該城市的網址', async () => {
    const { container } = renderAt('/');

    await userEvent.click(await screen.findByRole('button', { name: viewLabel(melbourne) }));

    await waitFor(() => expect(screen.getByText(strings.detail.back)).toBeInTheDocument());
    expect(container.querySelector('.app')).toHaveAttribute('data-view', 'detail');
  });

  it('未知網址導回清單頁，不會白畫面', async () => {
    renderAt('/this/does/not/exist');
    expect(await screen.findByRole('button', { name: viewLabel(hsinchu) })).toBeInTheDocument();
  });
});
