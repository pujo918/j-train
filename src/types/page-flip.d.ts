declare module 'page-flip' {
  export class PageFlip {
    constructor(element: HTMLElement, settings: Record<string, unknown>);
    loadFromHTML(items: NodeListOf<Element> | HTMLElement[]): void;
    on(event: string, callback: (e: { data?: number }) => void): void;
    flipPrev(): void;
    flipNext(): void;
    turnToPage(pageNum: number): void;
    getCurrentPageIndex(): number;
    destroy(): void;
  }
}
