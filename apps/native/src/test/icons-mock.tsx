// A DOM stand-in for src/icons.ts, so the screens render under jsdom without react-native-svg. It keeps what the
// screens decide: which icon, and the `title` that names it (an icon without one is hidden, as on a device).
interface IconProps {
	size?: number;
	color?: string;
	title?: string;
}

function icon(name: string) {
	return function Icon({ size = 24, color, title }: IconProps) {
		return (
			<svg
				data-icon={name}
				width={size}
				height={size}
				color={color}
				aria-label={title}
				aria-hidden={title ? undefined : true}
			/>
		);
	};
}

export const Left = icon("left");
export const Plus = icon("plus");
export const Star = icon("star");
