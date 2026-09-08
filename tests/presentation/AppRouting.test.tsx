import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../../src/App';
import { useFavoriteCitiesStore } from '../../src/application/stores/useFavoriteCitiesStore';
import { useWeatherStore } from '../../src/application/stores/useWeatherStore';
import { DEFAULT_FAVORITE_CITIES } from '../../src/shared/constants';

/**
 * 路由測試（PRD.md 第 7 節 v1.2：城市可分享的深層連結）。
 * 驗證的正是「當初用 useState 切換畫面做不到」的兩件事：
 * 直接以網址進入某個城市，以及點城市後網址會變（可複製分享／加書籤）。
 */

const melbourne = DEFAULT_FAVORITE_CITIES[1];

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
    expect(await screen.findByRole('button', { name: '查看 新竹 詳細預報' })).toBeInTheDocument();
  });

  it('直接以 /city/<id> 進入即可看到該城市的詳細頁（深層連結）', async () => {
    renderAt(`/city/${encodeURIComponent(melbourne.id)}`);

    expect(await screen.findByText(/返回城市清單/)).toBeInTheDocument();
    expect(screen.getByText('墨爾本')).toBeInTheDocument();
  });

  it('點擊城市卡片後會導向該城市的網址', async () => {
    renderAt('/');

    await userEvent.click(await screen.findByRole('button', { name: '查看 墨爾本 詳細預報' }));

    await waitFor(() => expect(screen.getByText(/返回城市清單/)).toBeInTheDocument());
  });

  it('未知網址導回清單頁，不會白畫面', async () => {
    renderAt('/this/does/not/exist');
    expect(await screen.findByRole('button', { name: '查看 新竹 詳細預報' })).toBeInTheDocument();
  });
});
